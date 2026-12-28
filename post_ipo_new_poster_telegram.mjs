import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadMergedIpoMap } from './sync-cron.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_CHANNEL_ID = '@liveipotrader';
const DEFAULT_STATE_FILE = path.join(__dirname, '.ipo-new-poster-state.json');
const DEFAULT_OUTPUT_DIR = path.join(__dirname, 'ipo-new-posters');

function parseArgs(argv) {
    const opts = {
        force: process.env.FORCE_POST === 'true',
        dryRun: process.env.DRY_RUN === 'true',
        targetIpoId: (process.env.TARGET_IPO_ID || '').trim().toUpperCase(),
        stateFile: process.env.POSTER_STATE_FILE || DEFAULT_STATE_FILE,
        outputDir: process.env.POSTER_OUTPUT_DIR || DEFAULT_OUTPUT_DIR
    };

    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === '--force' || arg === '-f') opts.force = true;
        else if (arg === '--dry-run' || arg === '-d') opts.dryRun = true;
        else if (arg === '--ipo' && argv[i + 1]) opts.targetIpoId = String(argv[++i]).trim().toUpperCase();
        else if (arg.startsWith('--ipo=')) opts.targetIpoId = arg.slice('--ipo='.length).trim().toUpperCase();
        else if (arg === '--state-file' && argv[i + 1]) opts.stateFile = path.resolve(argv[++i]);
        else if (arg === '--output-dir' && argv[i + 1]) opts.outputDir = path.resolve(argv[++i]);
    }
    return opts;
}

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function normalizeIsoDate(dateStr) {
    if (!dateStr || typeof dateStr !== 'string') return '';
    const trimmed = dateStr.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const d = new Date(trimmed);
    return !isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
}

function formatDateReadable(dateStr) {
    const iso = normalizeIsoDate(dateStr);
    if (!iso) return dateStr || 'TBA';
    const [yyyy, mm, dd] = iso.split('-');
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${dd} ${months[parseInt(mm, 10) - 1] || mm} ${yyyy}`;
}

function formatFaceValue(val) {
    if (!val) return '₹10 per share';
    const s = String(val).trim();
    if (s.includes('per share') || s.includes('₹')) return s;
    return `₹${s} per share`;
}

function formatIssueSizeWithAmount(rawVal, price) {
    if (!rawVal || rawVal === 'N/A' || rawVal === '-') return 'N/A';
    const str = String(rawVal).trim();
    if (str.toLowerCase() === 'nil') return 'Nil';
    if (/\d[\d,]*\s*shares/i.test(str) && /₹/i.test(str)) {
        return str.replace(/\s+/g, ' ');
    }
    const cleanNum = str.replace(/shares?/i, '').replace(/,/g, '').trim();
    const cutOff = parseFloat(price) || 0;
    if (/^\d+(\.\d+)?$/.test(cleanNum)) {
        const sharesNum = Math.round(parseFloat(cleanNum));
        const fmtShares = sharesNum.toLocaleString('en-IN');
        if (cutOff > 0 && sharesNum > 0) {
            const totalCr = (sharesNum * cutOff) / 10000000;
            const crStr = (totalCr >= 100 && totalCr % 1 === 0) ? totalCr.toLocaleString('en-IN') : totalCr.toFixed(2);
            return `${fmtShares} shares (agg. up to ₹${crStr} Cr)`;
        }
        return `${fmtShares} shares`;
    }
    const crMatch = str.match(/₹?\s*([\d,]+(?:\.\d+)?)\s*(?:Cr|crore)?/i);
    if (crMatch && cutOff > 0) {
        const crVal = parseFloat(crMatch[1].replace(/,/g, ''));
        if (crVal > 0) {
            const calcShares = Math.round((crVal * 10000000) / cutOff);
            if (calcShares > 0) {
                const crFmt = (crVal >= 100 && crVal % 1 === 0) ? crVal.toLocaleString('en-IN') : crVal;
                return `${calcShares.toLocaleString('en-IN')} shares (agg. up to ₹${crFmt} Cr)`;
            }
        }
    }
    return str;
}

function readState(stateFile) {
    try {
        if (fs.existsSync(stateFile)) {
            const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
            return { postedIds: parsed?.postedIds && typeof parsed.postedIds === 'object' ? parsed.postedIds : {} };
        }
    } catch (err) {
        console.warn(`⚠️ Could not read new IPO poster state (${stateFile}):`, err.message);
    }
    return { postedIds: {} };
}

function writeState(stateFile, stateObj) {
    const payload = {
        postedIds: stateObj.postedIds || {},
        lastRunAt: new Date().toISOString()
    };
    fs.mkdirSync(path.dirname(stateFile), { recursive: true });
    fs.writeFileSync(stateFile, JSON.stringify(payload, null, 2), 'utf8');
}

function loadBrandLogoDataUri() {
    const logoPath = path.join(__dirname, 'liveipo-logo.jpg');
    if (fs.existsSync(logoPath)) {
        return `data:image/jpeg;base64,${fs.readFileSync(logoPath).toString('base64')}`;
    }
    return '';
}

async function resolveCompanyLogoDataUri(logoUrl) {
    if (!logoUrl || typeof logoUrl !== 'string') return '';
    let trimmed = logoUrl.trim();
    if (trimmed.includes('_next/image/?url=')) {
        try {
            const inner = new URL(trimmed).searchParams.get('url');
            if (inner) trimmed = inner;
        } catch (_) {}
    }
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
        const ct = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        const mime = ct.startsWith('image/') ? ct : 'image/png';
        const b64 = Buffer.from(res.data).toString('base64');
        return b64 ? `data:${mime};base64,${b64}` : '';
    } catch (err) {
        console.warn(`  ⚠️ Could not load company logo (${trimmed}): ${err.message}`);
        return '';
    }
}

function extractDetailsMetrics(ipo) {
    const lotRaw = Number(ipo.lotRaw) || parseInt(String(ipo.lotSize || ''), 10) || 0;
    let cutOff = Number(ipo.cutOff) || 0;
    if (cutOff <= 0 && ipo.priceBand) {
        const nums = String(ipo.priceBand).replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
        if (nums && nums.length > 0) cutOff = parseFloat(nums[nums.length - 1]) || 0;
    }
    const minInvest = (cutOff > 0 && lotRaw > 0) ? (cutOff * lotRaw) : 0;

    return {
        openStr: ipo.openDate ? formatDateReadable(ipo.openDate) : 'TBA',
        closeStr: ipo.closeDate ? formatDateReadable(ipo.closeDate) : 'TBA',
        allotStr: ipo.allotmentDate ? formatDateReadable(ipo.allotmentDate) : 'TBA',
        listStr: ipo.listingDate ? formatDateReadable(ipo.listingDate) : 'TBA',
        priceBandText: ipo.priceBand && ipo.priceBand !== '₹-' ? `₹${String(ipo.priceBand).replace(/^₹/, '')}` : 'TBA',
        issuePriceText: cutOff > 0 ? `₹${cutOff} per share` : 'TBA',
        lotSizeText: lotRaw > 0 ? `${lotRaw.toLocaleString('en-IN')} Shares` : (ipo.lotSize || 'TBA'),
        minInvestText: minInvest > 0 ? `₹${minInvest.toLocaleString('en-IN')}` : (ipo.minInvestment || 'TBA'),
        faceValueText: formatFaceValue(ipo.faceValue),
        empDiscountText: ipo.empDiscount || 'Nil',
        totalIssueText: formatIssueSizeWithAmount(ipo.totalSize, cutOff),
        freshIssueText: formatIssueSizeWithAmount(ipo.freshIssue, cutOff),
        ofsText: formatIssueSizeWithAmount(ipo.ofs, cutOff),
        listedOnText: ipo.listingAt || 'BSE, NSE'
    };
}

function buildNewIpoPosterHtml(ipo, metrics, companyLogoUri, brandLogoUri) {
    const ipoName = String(ipo.name || 'IPO Details').trim();
    const ipoType = `${ipo.type || 'Mainboard'} IPO`;
    const isSme = /sme/i.test(ipoType);

    const metaParts = [];
    if (metrics.priceBandText !== 'TBA') metaParts.push(`Price: ${metrics.priceBandText}`);
    if (ipo.openDate && ipo.closeDate) metaParts.push(`Dates: ${metrics.openStr} to ${metrics.closeStr}`);
    const metaLine = metaParts.join('  •  ');

    const initials = ipoName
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
        : `<span style="font-size:14px; font-weight:800; color:#0f172a; letter-spacing:0.4px; white-space:nowrap;">${escapeHtml(initials)}</span>`;

    const brandLogoHtml = brandLogoUri
        ? `<div style="flex:0 0 auto; background:#ffffff; padding:3px 7px; border-radius:7px; border:1px solid #cbd5e1; box-shadow:0 2px 6px rgba(15,23,42,0.08); display:inline-flex; align-items:center; justify-content:center;">
               <img src="${brandLogoUri}" alt="LiveIPO" style="height:28px; width:auto; display:block; object-fit:contain;">
           </div>`
        : '';

    const renderTableRows = (rows) => rows.map((r, idx) => `
        <tr style="background:${idx % 2 === 1 ? '#f8fafc' : '#ffffff'};">
            <td style="text-align:left; color:#475569; font-weight:500;">${escapeHtml(r.label)}</td>
            <td style="text-align:right; color:${r.bold ? '#0f172a' : '#1e293b'}; font-weight:${r.bold ? '800' : '600'};">${escapeHtml(r.value)}</td>
        </tr>
    `).join('');

    const datesRowsHtml = renderTableRows([
        { label: 'IPO Open Date', value: metrics.openStr },
        { label: 'IPO Close Date', value: metrics.closeStr },
        { label: 'Basis of Allotment', value: metrics.allotStr },
        { label: 'Listing Date', value: metrics.listStr, bold: true }
    ]);

    const keyRowsHtml = renderTableRows([
        { label: 'Price Band', value: metrics.priceBandText },
        { label: 'Issue Price', value: metrics.issuePriceText },
        { label: 'Lot Size', value: metrics.lotSizeText },
        { label: 'Minimum Investment per Lot', value: metrics.minInvestText, bold: true },
        { label: 'Face Value', value: metrics.faceValueText },
        { label: 'Employee Discount', value: metrics.empDiscountText },
        { label: 'Total Issue Size', value: metrics.totalIssueText },
        { label: 'Fresh Issue', value: metrics.freshIssueText },
        { label: 'Offer For Sale', value: metrics.ofsText },
        { label: 'Listed on', value: metrics.listedOnText }
    ]);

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
    body { background: #ffffff; display: inline-block; }
    #posterCaptureRoot { background: #ffffff; padding: 10px; display: inline-block; }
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
        margin-bottom: 6px;
    }
    table.table-data { width: 100%; border-collapse: collapse; }
    table.table-data td {
        padding: 7px 10px;
        border-bottom: 1px solid #f1f5f9;
        font-size: 12.5px;
    }
    table.table-data tr:last-child td { border-bottom: none; }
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
                    <span style="background:linear-gradient(135deg,#10b981 0%,#059669 100%); color:#ffffff; padding:3px 9px; border-radius:5px; font-size:11px; font-weight:800; letter-spacing:0.2px; box-shadow:0 2px 6px rgba(0,0,0,0.2);">🆕 New IPO</span>
                </div>
                ${metaLine ? `<div style="font-size:12px; color:#cbd5e1; margin-top:5px; font-weight:600; letter-spacing:0.1px;">${escapeHtml(metaLine)}</div>` : ''}
            </div>
            <div style="flex:0 0 auto; background:rgba(14,165,233,0.2); border:1.5px solid rgba(56,189,248,0.65); color:#f0f9ff; padding:6px 14px; border-radius:22px; font-size:12px; font-weight:800; letter-spacing:0.15px; white-space:nowrap; box-shadow:0 2px 8px rgba(2,132,199,0.25);">
                📋 Important Dates &amp; Details
            </div>
        </div>

        <div style="padding:16px 22px 14px 22px; background:#ffffff;">
            <div class="sub-section-title">Important Dates</div>
            <table class="table-data" style="margin-bottom:14px;">
                <tbody>${datesRowsHtml}</tbody>
            </table>

            <div class="sub-section-title">Key Details</div>
            <table class="table-data">
                <tbody>${keyRowsHtml}</tbody>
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

function buildTelegramCaption(ipo, metrics) {
    const ipoName = escapeHtml(ipo.name || 'IPO Details');
    const ipoType = escapeHtml(`${ipo.type || 'Mainboard'} IPO`);
    const detailUrl = `https://liveipo.in/ipo-detail.html?id=${encodeURIComponent(ipo.id || '')}`;

    const lines = [
        `🆕 <b>New IPO Alert: ${ipoName}</b> (${ipoType})`,
        `📋 <i>Important Dates &amp; Key Details Added on Live IPO Portal!</i>`,
        '',
        `📅 <b>Open:</b> ${escapeHtml(metrics.openStr)}  |  <b>Close:</b> ${escapeHtml(metrics.closeStr)}`,
        `🎯 <b>Allotment:</b> ${escapeHtml(metrics.allotStr)}  |  <b>Listing:</b> ${escapeHtml(metrics.listStr)}`,
        `💰 <b>Price Band:</b> ${escapeHtml(metrics.priceBandText)}  •  <b>Lot:</b> ${escapeHtml(metrics.lotSizeText)}`,
        `💵 <b>Min Investment:</b> ${escapeHtml(metrics.minInvestText)}`
    ];

    if (metrics.totalIssueText && metrics.totalIssueText !== 'N/A') {
        lines.push(`📦 <b>Issue Size:</b> ${escapeHtml(metrics.totalIssueText)}`);
    }

    lines.push('');
    lines.push(`👉 Full Details, Live Subscription &amp; Check Allotment:\n<a href="${detailUrl}">${detailUrl}</a>`);
    lines.push('');
    lines.push('#NewIPO #IPOAlert #ImportantDates #LiveIPO #StockMarketIndia');

    const caption = lines.join('\n');
    return caption.length <= 1024 ? caption : caption.slice(0, 1020) + '...';
}

function findBrowserExecutable() {
    const envCandidates = [
        process.env.CHROME_PATH,
        process.env.CHROME_BIN,
        process.env.PUPPETEER_EXECUTABLE_PATH
    ].filter(Boolean);
    for (const c of envCandidates) {
        if (!c.includes('/') && !c.includes('\\')) return c;
        if (fs.existsSync(c)) return c;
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
    for (const c of pathCandidates) {
        if (fs.existsSync(c)) return c;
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

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, { method: 'POST', body: form });
    const json = await res.json();

    if (res.status === 429 && attempt === 1) {
        const retrySec = Number(json?.parameters?.retry_after) || 5;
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
    const channelId = (process.env.TELEGRAM_CHANNEL_ID || DEFAULT_CHANNEL_ID).trim();
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();

    if (!opts.targetIpoId) {
        console.log('ℹ️ No TARGET_IPO_ID provided. Skipping New IPO Telegram post.');
        return;
    }
    if (!opts.dryRun && !botToken) {
        throw new Error('TELEGRAM_BOT_TOKEN secret is missing!');
    }

    console.log(`🔑 [1/4] Config -> targetIpo=${opts.targetIpoId}, channel=${channelId}, force=${opts.force}, dryRun=${opts.dryRun}`);
    console.log('📡 [2/4] Loading Master IPO dataset...');
    const { dbData } = await loadMergedIpoMap();
    const entries = Object.values(dbData || {}).filter(x => x && typeof x === 'object' && x.id);
    const ipo = entries.find(x => String(x.id).toUpperCase() === opts.targetIpoId);

    if (!ipo) {
        console.log(`⚠️ IPO ${opts.targetIpoId} not found in master dataset. Nothing to post.`);
        return;
    }
    if (!opts.force && ipo.isPublished === false) {
        console.log(`📝 IPO ${opts.targetIpoId} is still a Draft (isPublished=false). Skipping Telegram post.`);
        return;
    }

    const state = readState(opts.stateFile);
    if (!opts.force && !opts.dryRun && state.postedIds[ipo.id]) {
        console.log(`✅ Important Dates & Details for ${ipo.id} (${ipo.name}) already posted at ${state.postedIds[ipo.id]}. Skipping duplicate.`);
        return;
    }

    fs.mkdirSync(opts.outputDir, { recursive: true });
    const brandLogoUri = loadBrandLogoDataUri();
    const executablePath = findBrowserExecutable();
    if (!executablePath) throw new Error('Chrome/Edge executable not found.');

    const { default: puppeteer } = await import('puppeteer-core');
    const browser = await puppeteer.launch({
        executablePath,
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu', '--font-render-hinting=medium']
    });

    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 1020, height: 1100, deviceScaleFactor: 2 });

        console.log(`🎨 [3/4] Generating HD Important Dates & Details poster for ${ipo.name} (${ipo.id})...`);
        const metrics = extractDetailsMetrics(ipo);
        const companyLogoUri = await resolveCompanyLogoDataUri(ipo.logo);
        const html = buildNewIpoPosterHtml(ipo, metrics, companyLogoUri, brandLogoUri);

        await page.setContent(html, { waitUntil: 'networkidle0', timeout: 12000 }).catch(() => {});
        await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));

        const captureEl = await page.$('#posterCaptureRoot');
        if (!captureEl) throw new Error('#posterCaptureRoot missing');

        const safeId = String(ipo.id).replace(/[^a-zA-Z0-9_-]/g, '');
        const outPng = path.join(opts.outputDir, `${safeId}_new_ipo.png`);
        await captureEl.screenshot({ path: outPng, type: 'png' });

        const caption = buildTelegramCaption(ipo, metrics);
        console.log(`  🖼️ Rendered ${outPng}`);

        if (opts.dryRun) {
            console.log(`  🧪 [Dry-Run] Caption preview for ${ipo.id}:\n${caption}\n`);
            return;
        }

        console.log(`📤 [4/4] Posting to Telegram (${channelId})...`);
        const tgResult = await sendTelegramPhoto(botToken, channelId, outPng, caption);
        console.log(`  🚀 Posted New IPO ${ipo.name} (${ipo.id}) -> Telegram msg #${tgResult?.message_id}`);

        state.postedIds[ipo.id] = new Date().toISOString();
        writeState(opts.stateFile, state);
    } finally {
        await browser.close();
    }
}

main().catch(err => {
    const msg = err?.message || String(err);
    if (process.env.GITHUB_ACTIONS) {
        console.log(`::error title=New IPO Poster Error::${msg.replace(/\r?\n/g, ' ')}`);
    }
    console.error('❌ New IPO Poster Error:', msg);
    process.exit(1);
});
