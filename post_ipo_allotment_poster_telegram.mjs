import axios from 'axios';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import vm from 'vm';
import { loadMergedIpoMap } from './sync-cron.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const sharedSandbox = { globalThis: null };
sharedSandbox.globalThis = sharedSandbox;
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'allotment-poster-shared.js'), 'utf8'), sharedSandbox);
const {
    extractAllotmentPosterMetrics,
    buildAllotmentPosterCardHtml
} = sharedSandbox.LiveIpoAllotmentPoster;

const DEFAULT_CHANNEL_ID = '@liveipotrader';
const DEFAULT_STATE_FILE = path.join(__dirname, '.ipo-allotment-poster-state.json');
const DEFAULT_OUTPUT_DIR = path.join(__dirname, 'ipo-allotment-posters');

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

function getIstIsoOffset(daysOffset = 0) {
    const d = new Date(Date.now() + daysOffset * 86400000);
    return d.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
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
        console.warn(`⚠️ Could not read allotment poster state (${stateFile}):`, err.message);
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

function buildPosterDocumentHtml(ipo, companyLogoUri, brandLogoUri) {
    const cardHtml = buildAllotmentPosterCardHtml(ipo, {
        companyLogoUri,
        brandLogoUri,
        checkerPath: 'liveipo.in/allotment-checker.html'
    });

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

function buildTelegramPayloadMeta(ipo) {
    const m = extractAllotmentPosterMetrics(ipo);
    const checkerUrl = `https://liveipo.in/allotment-checker.html?ipoId=${encodeURIComponent(m.id)}`;
    const detailUrl = `https://liveipo.in/ipo-detail.html?id=${encodeURIComponent(m.id)}`;
    const rawRegUrl = String(ipo.registrarUrl || '').trim();
    const validRegUrl = /^https?:\/\//i.test(rawRegUrl) ? rawRegUrl : '';

    const subBits = [];
    if (m.qibTimes) subBits.push(`QIB: ${m.qibTimes}`);
    if (m.niiTimes) subBits.push(`NII: ${m.niiTimes}`);
    if (m.retailTimes) subBits.push(`Retail: ${m.retailTimes}`);
    const subSummary = subBits.length > 0 ? ` (${subBits.join(' | ')})` : '';

    const lines = [
        `🎉 <b>${escapeHtml(m.name)}</b> (${escapeHtml(m.typeLabel)}) — <b>Allotment Out Now!</b>`,
        '',
        `💰 <b>Issue Price:</b> ${escapeHtml(m.cutOff > 0 ? `₹${m.cutOff}` : m.priceBandStr)}  •  <b>Lot:</b> ${escapeHtml(m.lotText)} (${escapeHtml(m.minInvText)})`,
        `📊 <b>Subscribed:</b> <b>${escapeHtml(m.totalTimes)}</b>${escapeHtml(subSummary)}`
    ];

    if (m.hasValidGmp) {
        lines.push(`🚀 <b>Unlisted Price:</b> ${escapeHtml(m.unlistedText)}  •  ${escapeHtml(m.unlistedSubText)}`);
    } else if (m.shortIssueSize) {
        lines.push(`📦 <b>Total Issue Size:</b> ${escapeHtml(m.totalSizeRaw || m.shortIssueSize)}`);
    }

    lines.push(`🏛️ <b>Registrar:</b> ${escapeHtml(m.regName)}`);
    if (m.listingDateText && m.listingDateText !== '-') {
        lines.push(`📅 <b>Listing Date:</b> ${escapeHtml(m.listingDateText)} (${escapeHtml(m.listingAt)})`);
    }

    lines.push('');
    lines.push(`👉 <b>1-Click Auto PAN Checker:</b> ${checkerUrl}`);
    lines.push(`🔗 <b>IPO Details:</b> ${detailUrl}`);
    lines.push('');
    lines.push('#AllotmentOut #IPOAllotment #LiveIPO #StockMarketIndia');

    let caption = lines.join('\n');
    if (caption.length > 1024) caption = caption.slice(0, 1020) + '...';

    const buttonRow = [
        { text: '🔍 Check Allotment Now (1-Click)', url: checkerUrl }
    ];
    if (validRegUrl) {
        buttonRow.push({ text: '🏛️ Official Registrar', url: validRegUrl });
    }

    return {
        caption,
        replyMarkup: { inline_keyboard: [buttonRow] }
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
    const channelId = (process.env.TELEGRAM_CHANNEL_ID || DEFAULT_CHANNEL_ID).trim();
    const botToken = (process.env.TELEGRAM_BOT_TOKEN || '').trim();
    const istToday = getIstIsoOffset(0);
    const istYesterday = getIstIsoOffset(-1);

    console.log(`🔑 [1/4] Allotment Poster Config -> targetIpo=${opts.targetIpoId || 'RECENT OUT'}, channel=${channelId}, force=${opts.force}, dryRun=${opts.dryRun}`);
    if (!opts.dryRun && !botToken) {
        throw new Error('TELEGRAM_BOT_TOKEN secret is missing!');
    }

    console.log('📡 [2/4] Loading Master IPO dataset...');
    const { dbData } = await loadMergedIpoMap();
    const state = readState(opts.stateFile);

    let targets = [];
    if (opts.targetIpoId) {
        const ipo = dbData[opts.targetIpoId] || Object.values(dbData).find(x => String(x?.id || '').toUpperCase() === opts.targetIpoId);
        if (!ipo) {
            console.log(`ℹ️ IPO ID "${opts.targetIpoId}" not found in master dataset. Exiting.`);
            return;
        }
        if (!opts.force && ipo.isAllotmentOut !== true) {
            console.log(`ℹ️ IPO ${opts.targetIpoId} is not marked Allotment Out yet. Skipping.`);
            return;
        }
        if (!opts.force && !opts.dryRun && state.postedIds[ipo.id]) {
            console.log(`✅ Allotment Out poster for ${ipo.id} already posted at ${state.postedIds[ipo.id].postedAt}. Skipping duplicate.`);
            return;
        }
        targets = [ipo];
    } else {
        // Safe recent window guard: never blast historical IPOs!
        targets = Object.values(dbData).filter(ipo => {
            if (!ipo || !ipo.id || ipo.isAllotmentOut !== true) return false;
            if (!opts.force && !opts.dryRun && state.postedIds[ipo.id]) return false;
            const aDate = String(ipo.allotmentDate || '').trim();
            return aDate === istToday || aDate === istYesterday;
        });
    }

    if (targets.length === 0) {
        console.log('ℹ️ No pending Allotment Out IPOs to post.');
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
        await page.setViewport({ width: 1020, height: 800, deviceScaleFactor: 2 });

        console.log(`🎨 [3/4] Rendering Allotment Out poster(s) for ${targets.length} IPO(s)...`);
        for (const ipo of targets) {
            const companyLogoUri = await resolveCompanyLogoDataUri(ipo.logo);
            const html = buildPosterDocumentHtml(ipo, companyLogoUri, brandLogoUri);

            await page.setContent(html, { waitUntil: 'networkidle0', timeout: 10000 }).catch(() => {});
            await page.evaluate(() => (document.fonts ? document.fonts.ready : Promise.resolve()));

            const captureEl = await page.$('#posterCaptureRoot');
            if (!captureEl) throw new Error('#posterCaptureRoot not found');

            const safeId = String(ipo.id).replace(/[^a-zA-Z0-9_-]/g, '');
            const outPng = path.join(opts.outputDir, `${safeId}_allotment_out.png`);
            await captureEl.screenshot({ path: outPng, type: 'png' });

            const { caption, replyMarkup } = buildTelegramPayloadMeta(ipo);
            console.log(`  🖼️ Rendered ${outPng}`);

            if (opts.dryRun) {
                console.log(`  🧪 [Dry-Run] Caption for ${ipo.id}:\n${caption}`);
                console.log(`  🧪 [Dry-Run] Buttons: ${JSON.stringify(replyMarkup)}\n`);
                postedCount++;
                continue;
            }

            console.log(`📤 [4/4] Posting ${ipo.name} (${ipo.id}) Allotment Out to Telegram (${channelId})...`);
            const tgResult = await sendTelegramPhotoWithButtons(botToken, channelId, outPng, caption, replyMarkup);
            console.log(`  🚀 Posted ${ipo.id}! Telegram msg #${tgResult?.message_id}`);

            state.postedIds[ipo.id] = {
                name: ipo.name,
                postedAt: new Date().toISOString(),
                messageId: tgResult?.message_id || null
            };
            writeState(opts.stateFile, state);
            postedCount++;
        }
    } finally {
        await browser.close();
    }

    console.log(`\n🏁 Allotment Out Poster completed: ${postedCount} posted.`);
}

main().catch(err => {
    const msg = err?.message || String(err);
    if (process.env.GITHUB_ACTIONS) {
        console.log(`::error title=Allotment Poster Error::${msg.replace(/\r?\n/g, ' ')}`);
    }
    console.error('❌ Allotment Poster Error:', msg);
    process.exit(1);
});
