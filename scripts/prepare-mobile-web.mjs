import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'dist-mobile');

// Strict allowlist of public user-facing files ONLY (admin.* and backend scripts NEVER enter the app bundle)
const PUBLIC_HTML_PAGES = [
    'index.html',
    'ipo-detail.html',
    'ipo-calendar.html',
    'allotment-checker.html',
    'my-demat-accounts.html',
    'ipo-bid.html',
    'ipo-form-print.html',
    'indices.html',
    'indices-history.html',
    'index-stocks.html',
    'stock-detail.html',
    'fii-dii-activity.html',
    'profile.html',
    'help-support.html',
    'terms-conditions.html',
    'privacy-policy.html',
    'disclaimer.html'
];

const PUBLIC_ASSETS = [
    'style.css',
    'script.js',
    'mobile-app.js',
    'allotment-poster-shared.js',
    'listing-poster-shared.js',
    'liveipo-logo.jpg',
    'manifest.json',
    'legal-data.json'
];

fs.rmSync(OUT_DIR, { recursive: true, force: true });
fs.mkdirSync(OUT_DIR, { recursive: true });

for (const asset of PUBLIC_ASSETS) {
    const src = path.join(ROOT, asset);
    if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(OUT_DIR, asset));
    }
}

for (const page of PUBLIC_HTML_PAGES) {
    const src = path.join(ROOT, page);
    if (!fs.existsSync(src)) {
        console.warn(`⚠️ Missing public page skipped: ${page}`);
        continue;
    }
    let html = fs.readFileSync(src, 'utf8');

    // Ensure safe-area viewport coverage
    html = html.replace(
        /<meta name="viewport" content="([^"]*)">/i,
        (full, content) => content.includes('viewport-fit=cover') ? full : `<meta name="viewport" content="${content}, viewport-fit=cover">`
    );

    // Inject native app runtime flag cleanly right before script.js
    if (!html.includes('__LIVEIPO_APP_MODE__')) {
        html = html.replace(
            /(<script\s+src="script\.js[^"]*"><\/script>)/i,
            '<script>window.__LIVEIPO_APP_MODE__ = true;</script>\n    $1'
        );
    }

    fs.writeFileSync(path.join(OUT_DIR, page), html, 'utf8');
}

console.log(`✅ Prepared clean mobile web bundle in dist-mobile/ (${PUBLIC_HTML_PAGES.length} pages, ${PUBLIC_ASSETS.length} assets).`);
