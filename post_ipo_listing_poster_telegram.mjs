import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import {
    loadMergedIpoMap,
    enrichIpoMarketData,
    fetchMoneycontrolExchangeFeeds,
    get_Chittorgarh_details_data
} from './sync-cron.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sharedSandbox = { globalThis: null };
sharedSandbox.globalThis = sharedSandbox;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'listing-poster-shared.js'), 'utf8'), sharedSandbox);
const {
    extractListingPosterMetrics,
    buildListingPosterCardHtml
} = sharedSandbox.LiveIpoListingPoster;

const DEFAULT_CHANNEL_ID = '@liveipotrader';
const DEFAULT_STATE_FILE = path.join(__dirname, '.ipo-listing-poster-state.json');
const DEFAULT_OUTPUT_DIR = path.join(__dirname, 'ipo-listing-posters');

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

function escapeHtml(str) {
    return String(str || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function readState(stateFile) {
    try {
        if (fs.existsSync(stateFile)) {
            const parsed = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
            return { postedIds: parsed?.postedIds && typeof parsed.postedIds === 'object' ? parsed.postedIds : {} };
        }
    } catch (err) {
        console.warn(`⚠️ Could not read listing poster state (${stateFile}):`, err.message);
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
        const ct = String(res.headers['content-type'] || '').split(';')[0].trim().toLowerCase();
        const mime = ct.startsWith('image/') ? ct : 'image/png';
        const b64 = Buffer.from(res.data).toString('base64');
        return b64 ? `data:${mime};base64,${b64}` : '';
    } catch (err) {
        console.warn(`  ⚠️ Could not fetch company logo (${trimmed}): ${err.message}`);
        return '';
    }
}

async function ensureLiveListingOpenPrice(ipo, istToday) {
    const hasPrice = () => Boolean((Number(ipo.listingPriceNse) > 0 || Number(ipo.listingPriceBse) > 0));
    if (hasPrice()) return true;

    const detailData = ipo.chittorgarhKey
        ? await get_Chittorgarh_details_data(ipo.chittorgarhKey).catch(() => null)
        : null;

    await enrichIpoMarketData(ipo, detailData, istToday).catch(() => false);
    if (hasPrice()) return true;

    // During 9:45-9:59 AM discovery, Moneycontrol may expose live pre-open/open price in pricecurrent for today
    if (ipo.mcScId) {
        try {
            const feeds = await fetchMoneycontrolExchangeFeeds(
                ipo.mcScId, ipo.isinCode, ipo.listingAt, ipo.bseCode, ipo.nseCode
            );
            const applyDay1Discovery = (feed, prop) => {
                if (!feed || ipo[prop]) return;
                const updDate = String(feed.lastupd || '').slice(0, 10);
                if (updDate !== istToday) return;
                const px = parseFloat(feed.OPN) || parseFloat(feed.pricecurrent) || 0;
                if (px > 0) ipo[prop] = px;
            };
            applyDay1Discovery(feeds?.nse, 'listingPriceNse');
            applyDay1Discovery(feeds?.bse, 'listingPriceBse');
        } catch (_) {}
    }

    return hasPrice();
}

function buildPosterDocumentHtml(ipo, companyLogoUri, brandLogoUri) {
    const cardHtml = buildListingPosterCardHtml(ipo, { companyLogoUri, brandLogoUri });
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<style>
  * { margin: 0; padding: 0; box-sizing: border-box; -webkit-font-smoothing: antialiased; text-rendering: geometricPrecision; }
  body { background: #ffffff; display: inline-block; }
  #posterCaptureRoot { background: #ffffff; padding: 10px; display: inline-block; }
</style>
</head>
<body>
  <div id="posterCaptureRoot">${cardHtml}</div>
</body>
</html>`;
}

function buildTelegramListingPayload(ipo) {
    const m = extractListingPosterMetrics(ipo);
    const detailUrl = `https://liveipo.in/ipo-detail.html?id=${encodeURIComponent(m.id)}`;
    const fmtPx = (n) => `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const fmtInt = (n) => `₹${Math.round(Number(n) || 0).toLocaleString('en-IN')}`;
    const sign = m.isFlat ? '' : (m.isProfit ? '+' : '-');
    const emoji = m.isProfit ? '🚀' : '📉';
    const gainText = m.isFlat ? 'Flat Listing (0.00%)' : `${sign}${Math.abs(m.pct).toFixed(2)}% ${m.isProfit ? 'Listing Gain' : 'Listing Loss'}`;

    const exList = m.exchangeCompare.map(item =>
        `${item.ex}: <b>${fmtPx(item.price)}</b> (${item.pct >= 0 ? '+' : ''}${item.pct.toFixed(2)}%)`
    ).join('  |  ');

    const lines = [
        `${emoji} <b>${escapeHtml(m.name)}</b> (${escapeHtml(m.typeLabel)}) — <b>Listing Update!</b>`,
        '',
        `🔔 <b>Listed at:</b> <b>${fmtPx(m.listPrice)}</b> (${escapeHtml(gainText)})`,
        `💰 <b>Offer Price:</b> ₹${m.cutOff}  •  <b>Lot:</b> ${m.lotRaw} Shares`
    ];
    if (exList) lines.push(`📊 ${exList}`);
    lines.push('');
    lines.push(`<b>Category Returns (${m.isProfit ? 'Profit' : 'Loss'}):</b>`);
    m.tiers.forEach(t => {
        lines.push(`• ${escapeHtml(t.title)} (${t.lots} Lot): Inv ${fmtInt(t.inv)} → <b>${sign}${fmtInt(t.pl)}</b>`);
    });
    lines.push('');
    lines.push(`👉 <b>Track Live Price &amp; Targets:</b> ${detailUrl}`);
    lines.push('');
    lines.push(`#IPOListing #${m.isProfit ? 'ListingGain' : 'IPOUpdate'} #LiveIPO #StockMarketIndia`);

    let caption = lines.join('\n');
    if (caption.length > 1024) caption = caption.slice(0, 1020) + '...';

    return {
        caption,
        replyMarkup: {
            inline_keyboard: [[
                { text: '📈 View Live Price & Details', url: detailUrl },
                { text: '🌐 LiveIPO Portal', url: 'https://liveipo.in/' }
            ]]
        }
    };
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

async function sendTelegramPhotoWithButtons(botToken, chatId, imagePath, captionHtml, replyMarkup, attempt = 1) {
    const pngBuffer = fs.readFileSync(imagePath);
    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('photo', new Blob([pngBuffer], { type: 'image/png' }), path.basename(imagePath));
    form.append('caption', captionHtml);
    form.append('parse_mode', 'HTML');
    if (replyMarkup) {
        form.append('reply_markup', JSON.stringify(replyMarkup));
    }

    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendPhoto`, {
        method: 'POST',
        body: form
    });
    const json = await res.json();

    if (res.status === 429 && attempt === 1) {
        const retrySec = Number(json?.parameters?.retry_after) || 5;
        console.warn(`⏳ Telegram rate limit hit, waiting ${retrySec}s...`);
        await new Promise(r => setTimeout(r, (retrySec + 1) * 1000));
        return sendTelegramPhotoWithButtons(botToken, chatId, imagePath, captionHtml, replyMarkup, 2);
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

    console.log(`🔑 [1/4] Listing Poster Config -> IST Date=${istToday}, targetIpo=${opts.targetIpoId || 'LISTING TODAY'}, channel=${channelId}, force=${opts.force}, dryRun=${opts.dryRun}`);
    if (!opts.dryRun && !botToken) {
        throw new Error('TELEGRAM_BOT_TOKEN secret is missing!');
    }

    console.log('📡 [2/4] Loading Master IPO dataset...');
    const { dbData } = await loadMergedIpoMap();
    const state = readState(opts.stateFile);

    let candidates = [];
    if (opts.targetIpoId) {
        const match = dbData[opts.targetIpoId] || Object.values(dbData).find(x => String(x?.id || '').toUpperCase() === opts.targetIpoId);
        if (match && (opts.force || (match.isPublished !== false && String(match.listingDate || '').trim() === istToday))) {
            candidates = [match];
        }
    } else {
        candidates = Object.values(dbData).filter(ipo =>
            ipo && ipo.id && ipo.isPublished !== false && String(ipo.listingDate || '').trim() === istToday
        );
    }

    const pending = (!opts.force && !opts.dryRun)
        ? candidates.filter(ipo => !state.postedIds[ipo.id])
        : candidates;

    if (pending.length === 0) {
        console.log(`ℹ️ No pending Listing Today IPOs for ${istToday}. Nothing to post.`);
        return;
    }

    console.log(`🔍 [3/4] Checking live Listing Open Price for ${pending.length} IPO(s)...`);
    const readyList = [];
    for (const ipo of pending) {
        const hasOpenPrice = await ensureLiveListingOpenPrice(ipo, istToday);
        const m = extractListingPosterMetrics(ipo);
        if (!hasOpenPrice || !m.hasListingPrice) {
            console.log(`  ⏳ Listing Open price not published yet for ${ipo.name} (${ipo.id}). Will retry cleanly on fallback window.`);
            continue;
        }
        readyList.push(ipo);
    }

    if (readyList.length === 0) {
        console.log('ℹ️ Listing prices are still awaiting discovery; skipping post until available.');
        return;
    }

    fs.mkdirSync(opts.outputDir, { recursive: true });
    const brandLogoUri = loadBrandLogoDataUri();
    const executablePath = findBrowserExecutable();
    if (!executablePath) {
        throw new Error('Chrome/Edge executable not found.');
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
    try {
        const page = await browser.newPage();
        await page.setViewport({ width: 980, height: 800, deviceScaleFactor: 2 });

        console.log(`📤 [4/4] Generating Listing Poster(s) & posting to Telegram (${channelId})...`);
        for (let i = 0; i < readyList.length; i++) {
            const ipo = readyList[i];
            const companyLogoUri = await resolveCompanyLogoDataUri(ipo.logo);
            const html = buildPosterDocumentHtml(ipo, companyLogoUri, brandLogoUri);

            await page.setContent(html, { waitUntil: 'networkidle0', timeout: 10000 }).catch(() => {});
            await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));

            const captureEl = await page.$('#posterCaptureRoot');
            if (!captureEl) throw new Error('#posterCaptureRoot missing');

            const safeId = String(ipo.id).replace(/[^a-zA-Z0-9_-]/g, '');
            const outPng = path.join(opts.outputDir, `${safeId}_listing_${istToday}.png`);
            await captureEl.screenshot({ path: outPng, type: 'png' });

            const { caption, replyMarkup } = buildTelegramListingPayload(ipo);
            console.log(`  🖼️ Rendered ${outPng}`);

            if (opts.dryRun) {
                console.log(`  🧪 [Dry-Run] Caption for ${ipo.id}:\n${caption}`);
                console.log(`  🧪 [Dry-Run] Buttons: ${JSON.stringify(replyMarkup)}\n`);
                postedCount++;
                continue;
            }

            const tgResult = await sendTelegramPhotoWithButtons(botToken, channelId, outPng, caption, replyMarkup);
            console.log(`  🚀 Posted Listing Update for ${ipo.name} (${ipo.id}) -> Telegram msg #${tgResult?.message_id}`);

            state.postedIds[ipo.id] = {
                name: ipo.name,
                listingDate: ipo.listingDate || istToday,
                postedAt: new Date().toISOString(),
                messageId: tgResult?.message_id || null
            };
            writeState(opts.stateFile, state);
            postedCount++;

            if (i < readyList.length - 1) {
                await new Promise(r => setTimeout(r, 700));
            }
        }
    } finally {
        await browser.close();
    }

    console.log(`\n🏁 Listing Day Poster completed: ${postedCount} posted.`);
}

main().catch(err => {
    const msg = err?.message || String(err);
    if (process.env.GITHUB_ACTIONS) {
        console.log(`::error title=Listing Poster Error::${msg.replace(/\r?\n/g, ' ')}`);
    }
    console.error('❌ Listing Poster Error:', msg);
    process.exit(1);
});
