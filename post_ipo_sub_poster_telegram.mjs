import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
    loadMergedIpoMap,
    applyLiveSubscriptionToIpo,
    get_Chittorgarh_subscription_data
} from './sync-cron.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_CHANNEL_ID = '@liveipotrader';
const DEFAULT_STATE_FILE = path.join(__dirname, '.ipo-sub-poster-state.json');
const DEFAULT_OUTPUT_DIR = path.join(__dirname, 'ipo-sub-posters');

function parseArgs(argv) {
    const opts = {
        force: process.env.FORCE_POST === 'true',
        dryRun: process.env.DRY_RUN === 'true',
        targetIpoId: (process.env.TARGET_IPO_ID || '').trim().toUpperCase(),
        targetDate: (process.env.TARGET_DATE || '').trim(),
        stateFile: process.env.POSTER_STATE_FILE || DEFAULT_STATE_FILE,
        outputDir: process.env.POSTER_OUTPUT_DIR || DEFAULT_OUTPUT_DIR
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--force' || arg === '-f') opts.force = true;
        else if (arg === '--dry-run' || arg === '-d') opts.dryRun = true;
        else if (arg === '--ipo' && argv[i + 1]) opts.targetIpoId = String(argv[++i]).trim().toUpperCase();
        else if (arg.startsWith('--ipo=')) opts.targetIpoId = arg.slice('--ipo='.length).trim().toUpperCase();
        else if (arg === '--date' && argv[i + 1]) opts.targetDate = String(argv[++i]).trim();
        else if (arg.startsWith('--date=')) opts.targetDate = arg.slice('--date='.length).trim();
        else if (arg === '--state-file' && argv[i + 1]) opts.stateFile = path.resolve(argv[++i]);
        else if (arg === '--output-dir' && argv[i + 1]) opts.outputDir = path.resolve(argv[++i]);
    }
    return opts;
}

function getIstTodayIso() {
    return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
}

function normalizeIsoDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return '';
    const trimmed = dateStr.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const d = new Date(trimmed);
    if (!isNaN(d.getTime())) return d.toISOString().slice(0, 10);
    return '';
}

function formatDateReadable(dateStr) {
    const iso = normalizeIsoDate(dateStr);
    if (!iso) return dateStr || '-';
    const [yyyy, mm, dd] = iso.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const mName = months[parseInt(mm, 10) - 1] || mm;
    return `${dd} ${mName} ${yyyy}`;
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function isIpoLiveOnDate(ipo, istIsoDate) {
    if (!ipo || !istIsoDate) return false;
    const openIso = normalizeIsoDate(ipo.openDate);
    const closeIso = normalizeIsoDate(ipo.closeDate);
    const listIso = normalizeIsoDate(ipo.listingDate);
    if (ipo.isPublished === false || ipo.isAllotmentOut === true) return false;
    if (listIso && istIsoDate >= listIso) return false;
    const isClosingToday = Boolean(closeIso && istIsoDate === closeIso);
    const isOpenLive = Boolean(openIso && closeIso && istIsoDate >= openIso && istIsoDate < closeIso);
    return isClosingToday || isOpenLive;
}

function selectTargetIpos(dbData, opts, istToday) {
    const entries = Object.values(dbData || {}).filter(x => x && typeof x === 'object' && x.id);

    if (opts.targetIpoId) {
        const match = entries.find(x => String(x.id).toUpperCase() === opts.targetIpoId);
        if (!match) return [];
        if (opts.force || isIpoLiveOnDate(match, istToday)) return [match];
        console.log(`ℹ️ Target IPO ${opts.targetIpoId} is not Live on ${istToday} (${match.openDate}..${match.closeDate}). Pass --force to override.`);
        return [];
    }

    const liveList = entries.filter(ipo => isIpoLiveOnDate(ipo, istToday));
    liveList.sort((a, b) => {
        const aClosing = normalizeIsoDate(a.closeDate) === istToday ? 0 : 1;
        const bClosing = normalizeIsoDate(b.closeDate) === istToday ? 0 : 1;
        if (aClosing !== bClosing) return aClosing - bClosing;
        const cCmp = normalizeIsoDate(a.closeDate).localeCompare(normalizeIsoDate(b.closeDate));
        if (cCmp !== 0) return cCmp;
        const aMain = /sme/i.test(a.type || '') ? 1 : 0;
        const bMain = /sme/i.test(b.type || '') ? 1 : 0;
        if (aMain !== bMain) return aMain - bMain;
        return String(a.name || '').localeCompare(String(b.name || ''));
    });

    return liveList;
}

function readState(stateFile) {
    try {
        if (fs.existsSync(stateFile)) {
            return JSON.parse(fs.readFileSync(stateFile, 'utf8'));
        }
    } catch (err) {
        console.warn(`⚠️ Could not read state file (${stateFile}):`, err.message);
    }
    return { postedByDate: {} };
}

function writeState(stateFile, stateObj) {
    const cleanMap = {};
    const dates = Object.keys(stateObj.postedByDate || {}).sort().slice(-30);
    for (const d of dates) {
        cleanMap[d] = Array.from(new Set(stateObj.postedByDate[d] || []));
    }
    const payload = {
        postedByDate: cleanMap,
        lastRunAt: new Date().toISOString()
    };
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify(payload, null, 2), 'utf8');
}

function loadBrandLogoDataUri() {
    const logoPath = path.join(__dirname, 'liveipo-logo.jpg');
    if (fs.existsSync(logoPath)) {
        const b64 = fs.readFileSync(logoPath).toString('base64');
        return `data:image/jpeg;base64,${b64}`;
    }
    return '';
}

async function resolveCompanyLogoDataUri(logoUrl) {
    if (!logoUrl || typeof logoUrl !== 'string') return '';
    const trimmed = logoUrl.trim();
    if (trimmed.startsWith('data:image/')) return trimmed;
    if (!trimmed.startsWith('http://') && !trimmed.startsWith('https://')) return '';

    try {
        const res = await axios.get(trimmed, {
            responseType: 'arraybuffer',
            timeout: 10000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36'
            },
            validateStatus: s => s >= 200 && s < 400
        });
        const contentType = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        const mime = contentType.startsWith('image/') ? contentType : 'image/png';
        const b64 = Buffer.from(res.data).toString('base64');
        return b64 ? `data:${mime};base64,${b64}` : '';
    } catch (err) {
        console.warn(`  ⚠️ Could not load company logo (${trimmed}): ${err.message}`);
        return '';
    }
}

function computeSubscriptionMetrics(ipo) {
    const sharesData = Array.isArray(ipo.subShares) && ipo.subShares.length > 0
        ? ipo.subShares
        : [
            { cat: 'QIB', off: 0, app: 0 },
            { cat: 'NII', off: 0, app: 0 },
            { cat: 'B-NII(₹10L+)', off: 0, app: 0 },
            { cat: 'S-NII(₹2-10L)', off: 0, app: 0 },
            { cat: 'Retail', off: 0, app: 0 },
            { cat: 'Employee', off: 0, app: 0 },
            { cat: 'Shareholder', off: 0, app: 0 }
        ];

    let totalOfferedShares = 0;
    let totalAppliedShares = 0;
    const shareRows = sharesData.map(row => {
        const off = Number(row.off) || 0;
        const app = Number(row.app) || 0;
        if (row.cat !== 'B-NII(₹10L+)' && row.cat !== 'S-NII(₹2-10L)') {
            totalOfferedShares += off;
            totalAppliedShares += app;
        }
        const timesNum = (off > 0 && app > 0) ? (app / off) : null;
        return {
            cat: row.cat,
            off,
            app,
            offText: off > 0 ? off.toLocaleString('en-IN') : '-',
            appText: app > 0 ? app.toLocaleString('en-IN') : '-',
            timesNum,
            timesText: timesNum !== null ? `${timesNum.toFixed(2)}x` : '-'
        };
    });

    const totalTimes = totalOfferedShares > 0
        ? `${(totalAppliedShares / totalOfferedShares).toFixed(2)}x`
        : '0.00x';

    // Application-Wise Breakup matching script.js (lines 995-1067)
    const lotSizeNum = ipo.lotRaw || parseInt(ipo.lotSize, 10) || 1;
    let retailTotalShares = lotSizeNum;
    let sHniTotalShares = lotSizeNum * 14;
    let bHniTotalShares = lotSizeNum * 68;

    if (Array.isArray(ipo.customLots) && ipo.customLots.length > 0) {
        ipo.customLots.forEach(cl => {
            const appName = (cl?.app || '').toLowerCase();
            const lotVal = parseInt(cl?.lot, 10) || 1;
            const totalSh = lotVal * lotSizeNum;
            if (appName.includes('retail')) retailTotalShares = totalSh;
            else if (appName.includes('small') || appName.includes('s-nii') || appName.includes('s-hni')) sHniTotalShares = totalSh;
            else if (appName.includes('big') || appName.includes('b-nii') || appName.includes('b-hni')) bHniTotalShares = totalSh;
        });
    }

    let appSource = [];
    if (Array.isArray(ipo.subShares) && ipo.subShares.length > 0) {
        appSource = ipo.subShares
            .filter(s => s.cat === 'B-NII(₹10L+)' || s.cat === 'S-NII(₹2-10L)' || s.cat === 'Retail')
            .map(s => ({ cat: s.cat, off: Number(s.off) || 0, app: Number(s.app) || 0 }));
    } else if (Array.isArray(ipo.subApps) && ipo.subApps.length > 0) {
        appSource = ipo.subApps;
    }

    if (appSource.length === 0) {
        appSource = [
            { cat: 'B-NII(₹10L+)', off: 0, app: 0 },
            { cat: 'S-NII(₹2-10L)', off: 0, app: 0 },
            { cat: 'Retail', off: 0, app: 0 }
        ];
    }

    const appRows = appSource.map(row => {
        let reserveDivisor = retailTotalShares;
        let appliedDivisor = retailTotalShares;
        if (row.cat.includes('B-NII')) {
            reserveDivisor = sHniTotalShares;
            appliedDivisor = bHniTotalShares;
        } else if (row.cat.includes('S-NII')) {
            reserveDivisor = sHniTotalShares;
            appliedDivisor = sHniTotalShares;
        } else if (row.cat.includes('Retail')) {
            reserveDivisor = retailTotalShares;
            appliedDivisor = retailTotalShares;
        }

        const reserveApps = (row.off > 0 && reserveDivisor > 0) ? Math.round(row.off / reserveDivisor) : null;
        const appliedApps = (row.app > 0 && appliedDivisor > 0) ? Math.round(row.app / appliedDivisor) : null;
        const appTimes = (reserveApps && appliedApps !== null && reserveApps > 0)
            ? `${(appliedApps / reserveApps).toFixed(2)}x`
            : '-';

        return {
            cat: row.cat,
            resText: reserveApps !== null ? reserveApps.toLocaleString('en-IN') : '-',
            appText: appliedApps !== null ? appliedApps.toLocaleString('en-IN') : '-',
            timesText: appTimes
        };
    });

    return {
        shareRows,
        totalOfferedText: totalOfferedShares.toLocaleString('en-IN'),
        totalAppliedText: totalAppliedShares.toLocaleString('en-IN'),
        totalTimes,
        appRows
    };
}

function buildPosterHtml(ipo, metrics, companyLogoUri, brandLogoUri, istToday = '') {
    const ipoName = ipo.name || 'IPO Details';
    const ipoType = `${ipo.type || 'Mainboard'} IPO`;
    const isSme = /sme/i.test(ipoType);
    const isClosingToday = Boolean(istToday && normalizeIsoDate(ipo.closeDate) === istToday);
    const statusBadgeHtml = isClosingToday
        ? `<span style="background:linear-gradient(135deg,#d97706 0%,#ea580c 100%); color:#ffffff; padding:3px 9px; border-radius:5px; font-size:11px; font-weight:800; letter-spacing:0.2px; box-shadow:0 2px 6px rgba(0,0,0,0.2);">⏳ Closing Today</span>`
        : `<span style="background:linear-gradient(135deg,#16a34a 0%,#15803d 100%); color:#ffffff; padding:3px 9px; border-radius:5px; font-size:11px; font-weight:800; letter-spacing:0.2px; box-shadow:0 2px 6px rgba(0,0,0,0.2);">🔴 Live Now</span>`;

    const openStr = formatDateReadable(ipo.openDate);
    const closeStr = formatDateReadable(ipo.closeDate);
    const metaParts = [];
    if (ipo.priceBand && ipo.priceBand !== '₹-') metaParts.push(`Price: ₹${ipo.priceBand}`);
    if (ipo.openDate && ipo.closeDate) metaParts.push(`Dates: ${openStr} to ${closeStr}`);
    const metaLine = metaParts.join('  •  ');

    const fallbackInitials = ipoName
        .replace(/\b(IPO|Details|Limited|Ltd\.?)\b/gi, ' ')
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map(w => w[0])
        .join('')
        .toUpperCase() || 'IPO';

    const headerLogoHtml = companyLogoUri
        ? `<img src="${companyLogoUri}" alt="${escapeHtml(ipoName)}" style="max-height:40px; max-width:96px; width:auto; height:auto; display:block; object-fit:contain;">`
        : `<span style="font-size:14px; font-weight:800; color:#0f172a; letter-spacing:0.4px; white-space:nowrap;">${escapeHtml(fallbackInitials)}</span>`;

    const shareRowsHtml = metrics.shareRows.map((row, idx) => `
        <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
            <td style="text-align:left;">${escapeHtml(row.cat)}</td>
            <td>${escapeHtml(row.offText)}</td>
            <td>${escapeHtml(row.appText)}</td>
            <td style="font-weight:700;">${escapeHtml(row.timesText)}</td>
        </tr>
    `).join('');

    const appRowsHtml = metrics.appRows.map((row, idx) => `
        <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
            <td style="text-align:left;">${escapeHtml(row.cat)}</td>
            <td>${escapeHtml(row.resText)}</td>
            <td>${escapeHtml(row.appText)}</td>
            <td style="font-weight:700;">${escapeHtml(row.timesText)}</td>
        </tr>
    `).join('');

    const brandLogoHtml = brandLogoUri
        ? `<div style="flex:0 0 auto; background:#ffffff; padding:3px 7px; border-radius:7px; border:1px solid #cbd5e1; box-shadow:0 2px 6px rgba(15,23,42,0.08); display:inline-flex; align-items:center; justify-content:center;">
               <img src="${brandLogoUri}" alt="LiveIPO" style="height:28px; width:auto; display:block; object-fit:contain;">
           </div>`
        : '';

    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>
    * {
        margin: 0;
        padding: 0;
        box-sizing: border-box;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'DejaVu Sans', Arial, sans-serif;
        -webkit-font-smoothing: antialiased;
        text-rendering: geometricPrecision;
    }
    body {
        background: #ffffff;
        display: inline-block;
    }
    #posterCaptureRoot {
        background: #ffffff;
        padding: 10px;
        display: inline-block;
    }
    .poster-card {
        width: 960px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 14px;
        overflow: hidden;
    }
    .sub-section-title {
        font-size: 13px;
        font-weight: 800;
        color: #0369a1;
        letter-spacing: 0.15px;
        padding-left: 8px;
        border-left: 3.5px solid #0284c7;
        margin-bottom: 7px;
    }
    table.structured-table {
        width: 100%;
        border-collapse: collapse;
    }
    table.structured-table th,
    table.structured-table td {
        padding: 7.5px 10px;
        border: 1px solid #e2e8f0;
        font-size: 12.5px;
        color: #1e293b;
        text-align: center;
    }
    table.structured-table th {
        background: #f8fafc;
        color: #0f172a;
        font-weight: 700;
    }
</style>
</head>
<body>
<div id="posterCaptureRoot">
    <div class="poster-card">
        <div style="background:linear-gradient(135deg,#09152b 0%,#172a4f 55%,#0f172a 100%); color:#ffffff; padding:15px 22px; display:flex; align-items:center; justify-content:space-between; gap:16px; border-bottom:3px solid #38bdf8;">
            <div style="flex:0 0 auto; min-width:56px; max-width:112px; height:48px; background:#ffffff; padding:4px 8px; border-radius:10px; box-shadow:0 4px 12px rgba(0,0,0,0.3); display:inline-flex; align-items:center; justify-content:center;">
                ${headerLogoHtml}
            </div>
            <div style="flex:1 1 auto; text-align:center; min-width:0; padding:0 4px;">
                <div style="display:flex; align-items:center; justify-content:center; gap:8px; flex-wrap:wrap;">
                    <span style="font-size:18px; font-weight:800; color:#ffffff; letter-spacing:-0.25px; line-height:1.25;">${escapeHtml(ipoName)}</span>
                    <span style="background:${isSme ? 'linear-gradient(135deg,#9333ea 0%,#7e22ce 100%)' : 'linear-gradient(135deg,#0284c7 0%,#0ea5e9 100%)'}; color:#ffffff; padding:3px 9px; border-radius:5px; font-size:11px; font-weight:800; letter-spacing:0.2px; box-shadow:0 2px 6px rgba(0,0,0,0.2);">${escapeHtml(ipoType)}</span>
                    ${statusBadgeHtml}
                </div>
                ${metaLine ? `<div style="font-size:12px; color:#cbd5e1; margin-top:5px; font-weight:600; letter-spacing:0.1px;">${escapeHtml(metaLine)}</div>` : ''}
            </div>
            <div style="flex:0 0 auto; background:rgba(14,165,233,0.2); border:1.5px solid rgba(56,189,248,0.65); color:#f0f9ff; padding:6px 14px; border-radius:22px; font-size:12px; font-weight:800; letter-spacing:0.15px; white-space:nowrap; box-shadow:0 2px 8px rgba(2,132,199,0.25);">
                📈 Subscription Details
            </div>
        </div>

        <div style="padding:16px 22px 14px 22px; background:#ffffff;">
            <div class="sub-section-title">Subscription Details (No. of Shares)</div>
            <table class="structured-table" style="margin-bottom:14px;">
                <thead>
                    <tr>
                        <th style="text-align:left;">Category</th>
                        <th>Offered</th>
                        <th>Applied</th>
                        <th>Times</th>
                    </tr>
                </thead>
                <tbody>
                    ${shareRowsHtml}
                    <tr style="background:#f8fafc; font-weight:700;">
                        <td style="text-align:left;"><strong>Total</strong></td>
                        <td><strong>${escapeHtml(metrics.totalOfferedText)}</strong></td>
                        <td><strong>${escapeHtml(metrics.totalAppliedText)}</strong></td>
                        <td style="color:#1d4ed8;"><strong>${escapeHtml(metrics.totalTimes)}</strong></td>
                    </tr>
                </tbody>
            </table>

            <div class="sub-section-title">Application-Wise Breakup (Approx. no. of Apps)</div>
            <table class="structured-table">
                <thead>
                    <tr>
                        <th style="text-align:left;">Category</th>
                        <th>Reserve</th>
                        <th>Applied</th>
                        <th>Times</th>
                    </tr>
                </thead>
                <tbody>
                    ${appRowsHtml}
                </tbody>
            </table>
        </div>

        <div style="background:linear-gradient(90deg,#f8fafc 0%,#f1f5f9 100%); border-top:1.5px solid #e2e8f0; padding:10px 22px; display:flex; justify-content:space-between; align-items:center; gap:14px;">
            <div style="display:flex; align-items:center; gap:12px; text-align:left; min-width:0;">
                ${brandLogoHtml}
                <div style="display:flex; align-items:center; flex-wrap:wrap; gap:6px; min-width:0;">
                    <span style="font-size:13px; font-weight:800; color:#0f172a; white-space:nowrap;">Live IPO Portal</span>
                    <span style="font-size:11.5px; color:#475569; font-weight:600;">• Live IPO Tracking, Unlisted Price, Subscription &amp; Allotment</span>
                </div>
            </div>
            <div style="flex:0 0 auto; font-size:11.5px; font-weight:800; color:#ffffff; background:linear-gradient(135deg,#0284c7 0%,#0369a1 100%); padding:6px 14px; border-radius:20px; box-shadow:0 2px 6px rgba(2,132,199,0.25); white-space:nowrap;">
                🌐 www.liveipo.in
            </div>
        </div>
    </div>
</div>
</body>
</html>`;
}

function buildTelegramCaption(ipo, metrics, istToday) {
    const ipoName = escapeHtml(ipo.name || 'IPO Details');
    const ipoType = escapeHtml(`${ipo.type || 'Mainboard'} IPO`);
    const isClosingToday = normalizeIsoDate(ipo.closeDate) === istToday;
    const statusLine = isClosingToday
        ? '⏳ <i>Closing Today — 5:30 PM Final Subscription Update</i>'
        : '🔴 <i>Live Subscription Update — 5:30 PM IST</i>';

    const priceStr = ipo.priceBand && ipo.priceBand !== '₹-' ? `₹${escapeHtml(ipo.priceBand)}` : 'N/A';
    const lotStr = ipo.lotSize ? escapeHtml(ipo.lotSize) : (ipo.lotRaw ? `${ipo.lotRaw} Shares` : 'N/A');
    const datesStr = `${formatDateReadable(ipo.openDate)} to ${formatDateReadable(ipo.closeDate)}`;

    const pickCat = (label, prefix) => {
        const row = metrics.shareRows.find(r => r.cat === prefix);
        if (!row || row.off <= 0) return null;
        return `${label}: <b>${row.timesNum !== null ? row.timesText : '0.00x'}</b>`;
    };
    const catParts = [
        pickCat('QIB', 'QIB'),
        pickCat('NII', 'NII'),
        pickCat('Retail', 'Retail')
    ].filter(Boolean);

    let unlistedLine = '';
    const gmpNum = parseFloat(String(ipo.gmp || '').replace(/₹|,/g, '').trim());
    let issuePrice = parseFloat(ipo.cutOff) || 0;
    if (issuePrice <= 0 && ipo.priceBand) {
        const nums = String(ipo.priceBand).replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
        if (nums && nums.length > 0) issuePrice = parseFloat(nums[nums.length - 1]) || 0;
    }
    if (!isNaN(gmpNum) && gmpNum !== 0 && issuePrice > 0) {
        const unlisted = Math.round((issuePrice + gmpNum) * 100) / 100;
        const pct = Math.round(((gmpNum / issuePrice) * 100) * 10) / 10;
        const pctStr = Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
        const sign = pct > 0 ? '+' : '';
        unlistedLine = `🚀 <b>Unlisted Price:</b> ₹${unlisted.toLocaleString('en-IN')} (${sign}${pctStr})`;
    }

    const lines = [
        `📊 <b>${ipoName}</b> (${ipoType})`,
        statusLine,
        '',
        `💰 <b>Price:</b> ${priceStr}  •  <b>Lot:</b> ${lotStr}`,
        `📅 <b>Dates:</b> ${datesStr}`,
        ''
    ];

    if (catParts.length > 0) {
        lines.push(`📈 <b>Category Subscription:</b> ${catParts.join('  |  ')}`);
    }
    lines.push(`🔥 <b>Total Subscribed: ${escapeHtml(metrics.totalTimes)}</b>`);
    if (unlistedLine) lines.push(unlistedLine);

    lines.push('');
    lines.push(`👉 Full Details &amp; Allotment: https://liveipo.in/ipo-detail.html?id=${encodeURIComponent(ipo.id)}`);
    lines.push('');
    lines.push('#IPO #IPOSubscription #LiveIPO #StockMarketIndia');

    const caption = lines.join('\n');
    return caption.length <= 1024 ? caption : caption.slice(0, 1020) + '...';
}

function findBrowserExecutable() {
    const envCandidates = [
        process.env.CHROME_PATH,
        process.env.CHROME_BIN,
        process.env.PUPPETEER_EXECUTABLE_PATH
    ].filter(Boolean);

    for (const candidate of envCandidates) {
        if (!candidate.includes('/') && !candidate.includes('\\')) return candidate;
        if (fs.existsSync(candidate)) return candidate;
    }

    const pathCandidates = [
        '/usr/bin/google-chrome',
        '/usr/bin/google-chrome-stable',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
        'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ];

    for (const candidate of pathCandidates) {
        if (fs.existsSync(candidate)) return candidate;
    }

    return process.platform !== 'win32' ? 'google-chrome-stable' : null;
}

async function sendTelegramPhoto(botToken, chatId, imagePath, captionHtml, attempt = 1) {
    const pngBuffer = fs.readFileSync(imagePath);
    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('photo', new Blob([pngBuffer], { type: 'image/png' }), path.basename(imagePath));
    form.append('caption', captionHtml);
    form.append('parse_mode', 'HTML');

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: 'POST',
        body: form
    });
    const json = await res.json();

    if (res.status === 429 && attempt === 1) {
        const retrySec = Number(json?.parameters?.retry_after) || 5;
        console.warn(`⏳ Telegram rate limit hit, waiting ${retrySec}s before retry...`);
        await new Promise(r => setTimeout(r, (retrySec + 1) * 1000));
        return sendTelegramPhoto(botToken, chatId, imagePath, captionHtml, 2);
    }

    if (!res.ok || !json.ok) {
        throw new Error(`Telegram sendPhoto failed (${res.status}): ${json.description || JSON.stringify(json)}`);
    }
    return json.result;
}

async function main() {
    const opts = parseArgs(process.argv.slice(2));
    const istToday = opts.targetDate || getIstTodayIso();
    const channelId = (process.env.TELEGRAM_CHANNEL_ID || DEFAULT_CHANNEL_ID).trim();
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();

    console.log(`🔑 [1/4] Config -> IST Date=${istToday}, channel=${channelId}, force=${opts.force}, dryRun=${opts.dryRun}, targetIpo=${opts.targetIpoId || 'ALL LIVE'}`);
    if (!opts.dryRun && !botToken) {
        throw new Error('TELEGRAM_BOT_TOKEN secret is missing!');
    }

    console.log('📡 [2/4] Loading Master IPO dataset...');
    const { dbData } = await loadMergedIpoMap();
    const targetIpos = selectTargetIpos(dbData, opts, istToday);

    if (targetIpos.length === 0) {
        console.log(`ℹ️ No Live IPOs found for ${istToday}. Nothing to post.`);
        return;
    }

    const state = readState(opts.stateFile);
    if (!state.postedByDate || typeof state.postedByDate !== 'object') {
        state.postedByDate = {};
    }
    const alreadyPostedSet = new Set(state.postedByDate[istToday] || []);

    const pendingIpos = (!opts.force && !opts.dryRun)
        ? targetIpos.filter(ipo => !alreadyPostedSet.has(ipo.id))
        : targetIpos;

    console.log(`📋 Live IPOs today (${istToday}): ${targetIpos.length} | Pending to post: ${pendingIpos.length}`);
    if (pendingIpos.length === 0) {
        console.log(`✅ All Live IPOs for ${istToday} were already posted to ${channelId}. Skipping.`);
        return;
    }

    console.log('🔄 [3/4] Fetching finalized live subscription data from Chittorgarh...');
    for (const ipo of pendingIpos) {
        if (!ipo.manualSub && ipo.chittorgarhKey) {
            try {
                const liveSub = await get_Chittorgarh_subscription_data(ipo.chittorgarhKey);
                if (liveSub) {
                    applyLiveSubscriptionToIpo(ipo, liveSub);
                    console.log(`  ✓ Refreshed live subscription for ${ipo.name} (${ipo.id})`);
                }
            } catch (err) {
                console.warn(`  ⚠️ Live sub refresh failed for ${ipo.name}, using stored data: ${err.message}`);
            }
        }
    }

    fs.mkdirSync(opts.outputDir, { recursive: true });
    const brandLogoUri = loadBrandLogoDataUri();

    const executablePath = findBrowserExecutable();
    if (!executablePath) {
        throw new Error('Chrome/Edge executable not found. Set CHROME_PATH or run on ubuntu-latest.');
    }

    const { default: puppeteer } = await import('puppeteer-core');
    const browser = await puppeteer.launch({
        executablePath,
        headless: true,
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--font-render-hinting=medium'
        ]
    });

    let postedCount = 0;
    const failures = [];

    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1020, height: 900, deviceScaleFactor: 2 });

        console.log(`📤 [4/4] Generating HD posters & posting to Telegram (${channelId})...`);
        for (let idx = 0; idx < pendingIpos.length; idx++) {
            const ipo = pendingIpos[idx];
            try {
                const metrics = computeSubscriptionMetrics(ipo);
                const companyLogoUri = await resolveCompanyLogoDataUri(ipo.logo);
                const html = buildPosterHtml(ipo, metrics, companyLogoUri, brandLogoUri, istToday);

                await page.setContent(html, { waitUntil: 'networkidle0', timeout: 10000 }).catch(() => {});
                await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));

                const captureEl = await page.$('#posterCaptureRoot');
                if (!captureEl) throw new Error('#posterCaptureRoot missing');

                const safeId = String(ipo.id).replace(/[^a-zA-Z0-9_-]/g, '');
                const outPng = path.join(opts.outputDir, `${safeId}_${istToday}.png`);
                await captureEl.screenshot({ path: outPng, type: 'png' });

                const caption = buildTelegramCaption(ipo, metrics, istToday);
                console.log(`  🖼️ Rendered ${outPng} | Total: ${metrics.totalTimes}`);

                if (opts.dryRun) {
                    console.log(`  🧪 [Dry-Run] Caption preview for ${ipo.id}:\n${caption}\n`);
                    postedCount++;
                    continue;
                }

                const tgResult = await sendTelegramPhoto(botToken, channelId, outPng, caption);
                console.log(`  🚀 Posted ${ipo.name} (${ipo.id}) -> Telegram msg #${tgResult?.message_id}`);

                alreadyPostedSet.add(ipo.id);
                state.postedByDate[istToday] = Array.from(alreadyPostedSet);
                writeState(opts.stateFile, state);
                postedCount++;

                if (idx < pendingIpos.length - 1) {
                    await new Promise(r => setTimeout(r, 700));
                }
            } catch (ipoErr) {
                console.error(`  ❌ Failed for ${ipo.name} (${ipo.id}): ${ipoErr.message}`);
                failures.push({ id: ipo.id, name: ipo.name, error: ipoErr.message });
            }
        }
    } finally {
        await browser.close();
    }

    console.log(`\n🏁 Completed: ${postedCount}/${pendingIpos.length} IPO poster(s) processed.`);
    if (failures.length > 0) {
        throw new Error(`${failures.length} IPO poster(s) failed: ${failures.map(f => `${f.id} (${f.error})`).join('; ')}`);
    }
}

main().catch(err => {
    const msg = err?.message || String(err);
    if (process.env.GITHUB_ACTIONS) {
        console.log(`::error title=IPO Subscription Poster Error::${msg.replace(/\r?\n/g, ' ')}`);
    }
    console.error('❌ IPO Subscription Poster Error:', msg);
    process.exit(1);
});
