// ==========================================
// 0. CAPACITOR / MOBILE APP LIVE DATA BRIDGE
// ==========================================
(function initLiveIpoAppRuntimeBridge() {
    const PRIMARY_LIVE_HOST = "https://mehul2687.github.io/live-ipo-website";
    const FALLBACK_LIVE_HOST = "https://raw.githubusercontent.com/mehul2687/live-ipo-website/main";
    const LIVE_JSON_FILES = new Set([
        "ipo-data.json",
        "indices-data.json",
        "indices-history-data.json",
        "index-stocks-data.json",
        "stock_master.json",
        "fii-dii-data.json",
        "fii-dii-fno-data.json"
    ]);

    function isAppDataRewriteActive() {
        if (typeof window === "undefined") return false;
        if (window.__LIVEIPO_APP_MODE__ === true) return true;
        if (window.Capacitor && typeof window.Capacitor.isNativePlatform === "function" && window.Capacitor.isNativePlatform()) {
            return true;
        }
        return window.location.protocol === "capacitor:" || window.location.protocol === "ionic:";
    }

    if (typeof window !== "undefined" && typeof window.fetch === "function" && !window.__LIVEIPO_FETCH_PATCHED__) {
        window.__LIVEIPO_FETCH_PATCHED__ = true;
        const origFetch = window.fetch.bind(window);
        window.fetch = async function (input, init) {
            if (isAppDataRewriteActive() && typeof input === "string" && !/^https?:\/\//i.test(input)) {
                const cleaned = input.replace(/^\.?\//, "");
                const baseName = cleaned.split("?")[0];
                if (LIVE_JSON_FILES.has(baseName)) {
                    try {
                        const res = await origFetch(`${PRIMARY_LIVE_HOST}/${cleaned}`, init);
                        if (res && res.ok) return res;
                    } catch (_) {}
                    return origFetch(`${FALLBACK_LIVE_HOST}/${baseName}`, init);
                }
            }
            return origFetch(input, init);
        };
    }

    // Load mobile dark card UI + bottom nav automatically on user-facing pages
    if (typeof document !== "undefined" && !/\/(admin|login)\.html$/i.test(window.location.pathname || "")) {
        const injectScript = document.createElement("script");
        injectScript.src = "mobile-app.js?v=2026.12.31.3";
        injectScript.defer = true;
        (document.head || document.documentElement).appendChild(injectScript);
    }
})();

// ==========================================
// 1. JSONBin.io & VERSION CONFIGURATION
// ==========================================
const BIN_ID = "6aaf80f9ac6210605ae1bce6";
const API_KEY = "$2a$10$Pl5b/ekYZXhRBmQVY6DwieMC10GztytHM9d7CnR0zqmje7BWYj6yC";

const MASTER_IPO_KEY = 'live_ipo_master_cloud_data';
const DATA_VERSION_KEY = 'live_ipo_data_version_v1';
const CURRENT_VERSION = '2026.09.19-V1';

const initialDefaultData = {
    "PSL": {
        id: "PSL",
        name: "Purple Style Labs IPO Details",
        logo: "https://www.liveipo.in/liveipo_logo.jpg",
        type: "Mainboard",
        about: "Purple Style Labs IPO is a book build issue of ₹680.00 crores...",
        priceBand: "546 to 575",
        cutOff: 575,
        lotRaw: 26,
        lotSize: "26 Shares",
        faceValue: "₹10 per share",
        minInvestment: "₹14,950",
        empDiscount: "Nil",
        totalSize: "1,18,26,087 shares (agg. up to ₹680.00 Cr)",
        freshIssue: "86,95,652 shares (agg. up to ₹500.00 Cr)",
        ofs: "31,30,435 shares (agg. up to ₹180.00 Cr)",
        listingAt: "BSE, NSE",
        openDate: "2026-08-31",
        closeDate: "2026-09-02",
        allotmentDate: "2026-09-03",
        listingDate: "2026-09-07",
        gmp: "50",
        estPrice: "₹625",
        kostak: "₹500",
        ss: "₹3,000",
        bseCode: "544123",
        nseCode: "PSL",
        isinCode: "INE0XYZ12345",
        expectedListingPrice: "₹625",
        bookProfit: "₹1,300",
        stopLoss: "₹530",
        drhpLink: "https://www.sebi.gov.in/",
        rhpLink: "https://www.nseindia.com/",
        anchorLink: "https://www.bseindia.com/",
        valuation: {
            eps: "₹15.24",
            pe: "37.72x",
            ronw: "24.50%",
            nav: "₹62.10",
            ebitdaMargin: "18.40%",
            patMargin: "9.20%"
        },
        reservation: [
            { category: "QIB", shares: "2,576,000", percentage: "50.00%" },
            { category: "NII (HNI)", shares: "772,800", percentage: "15.00%" },
            { category: "Retail", shares: "1,803,200", percentage: "35.00%" }
        ],
        subShares: [
            { cat: "QIB", off: 0, app: 0 },
            { cat: "NII", off: 2576000, app: 2236000 },
            { cat: "B-NII(₹10L+)", off: 0, app: 0 },
            { cat: "S-NII(₹2-10L)", off: 0, app: 0 },
            { cat: "Retail", off: 2576000, app: 800000 },
            { cat: "Employee", off: 0, app: 0 },
            { cat: "Shareholder", off: 0, app: 0 }
        ],
        subApps: [
            { cat: "B-NII(₹10L+)", off: 0, app: 0 },
            { cat: "S-NII(₹2-10L)", off: 0, app: 0 },
            { cat: "Retail", off: 0, app: 0 }
        ],
        fin: {
            fy23: { yr: "FY-2023", ast: "-", rev: "-", exp: "-", prf: "-" },
            fy24: { yr: "FY-2024", ast: "31.76", rev: "62.75", exp: "53.54", prf: "6.16" },
            fy25: { yr: "FY-2025", ast: "69.32", rev: "79.98", exp: "70.32", prf: "6.66" },
            fy26: { yr: "FY-2026", ast: "99.84", rev: "90.84", exp: "79.99", prf: "7.53" }
        },
        customLots: [
            { app: "Retail Min", lot: 1 },
            { app: "Small HNI", lot: 14 },
            { app: "Big HNI", lot: 68 }
        ],
        regName: "Link Intime India Private Ltd",
        regWeb: "linkintime.co.in",
        regEmail: "psl.ipo@linkintime.co.in",
        leadManagers: "Axis Capital"
    }
};

// ==========================================
// MASTER DATA FETCHING (Cloud & Local Sync)
// ==========================================
function mergePublicIpoRecords(archiveRec = {}, liveRec = {}) {
    if (!archiveRec || typeof archiveRec !== 'object') return liveRec;
    if (!liveRec || typeof liveRec !== 'object') return archiveRec;
    const archMs = archiveRec.lastUpdated ? new Date(archiveRec.lastUpdated).getTime() : 0;
    const liveMs = liveRec.lastUpdated ? new Date(liveRec.lastUpdated).getTime() : 0;
    const merged = (liveMs >= archMs) ? { ...archiveRec, ...liveRec } : { ...liveRec, ...archiveRec };

    // Keep full description & archival sub-tables from ipo-data.json if JSONBin was compacted
    if (archiveRec.about && (!liveRec.about || (typeof liveRec.about === 'string' && liveRec.about.endsWith('...') && archiveRec.about.length > liveRec.about.length))) {
        merged.about = archiveRec.about;
    }
    for (const key of ['fin', 'valuation', 'customLots', 'subApps', 'subShares', 'reservation']) {
        if (archiveRec[key] !== undefined && (liveRec[key] === undefined || liveRec[key] === null)) {
            merged[key] = archiveRec[key];
        }
    }
    if (liveMs > archMs && Array.isArray(liveRec.subShares)) merged.subShares = liveRec.subShares;
    if (liveMs > archMs && Array.isArray(liveRec.subApps)) merged.subApps = liveRec.subApps;
    return merged;
}

function isIpoPublished(ipo) {
    return Boolean(ipo && typeof ipo === 'object' && ipo.isPublished !== false);
}

function filterPublishedIpos(rawMap) {
    const out = {};
    if (!rawMap || typeof rawMap !== 'object') return out;
    for (const [id, rec] of Object.entries(rawMap)) {
        if (isIpoPublished(rec)) out[id] = rec;
    }
    return out;
}

async function getMasterIpoData({ includeUnpublished = false } = {}) {
    const fetchWithTimeout = async (url, opts = {}, ms = 7500) => {
        const ctrl = new AbortController();
        const tid = setTimeout(() => ctrl.abort(), ms);
        try {
            return await fetch(url, { ...opts, signal: ctrl.signal });
        } finally {
            clearTimeout(tid);
        }
    };

    let archiveData = null;
    let jsonbinData = null;

    const [archRes, binRes] = await Promise.allSettled([
        fetchWithTimeout(`./ipo-data.json?t=${Date.now()}`, { cache: 'no-store' }, 6000),
        fetchWithTimeout(`https://api.jsonbin.io/v3/b/${BIN_ID}/latest?t=${Date.now()}`, {
            cache: 'no-store',
            headers: { 'X-Master-Key': API_KEY }
        }, 7000)
    ]);

    if (archRes.status === 'fulfilled' && archRes.value && archRes.value.ok) {
        try {
            const parsed = await archRes.value.json();
            const d = (parsed && parsed.ipos && typeof parsed.ipos === 'object') ? parsed.ipos : parsed;
            if (d && typeof d === 'object' && Object.keys(d).length > 0) archiveData = d;
        } catch (_) {}
    }

    if (binRes.status === 'fulfilled' && binRes.value && binRes.value.ok) {
        try {
            const result = await binRes.value.json();
            const d = result && result.record && (result.record.ipos || result.record);
            if (d && typeof d === 'object' && Object.keys(d).length > 0) jsonbinData = d;
        } catch (_) {}
    }

    // Fallback via Cloudflare Worker Edge Proxy if JSONBin direct read failed/timed out
    if (!jsonbinData) {
        try {
            const wRes = await fetchWithTimeout(`https://liveipo-sync.mehul2687.workers.dev/cloud-data?_t=${Date.now()}`, {
                cache: 'no-store'
            }, 6500);
            if (wRes.ok) {
                const wJson = await wRes.json();
                if (wJson && wJson.ok && wJson.ipos && typeof wJson.ipos === 'object' && Object.keys(wJson.ipos).length > 0) {
                    jsonbinData = wJson.ipos;
                }
            }
        } catch (err) {
            console.warn("Worker /cloud-data fallback error:", err);
        }
    }

    if (archiveData || jsonbinData) {
        const merged = {};
        if (archiveData) {
            for (const [id, rec] of Object.entries(archiveData)) {
                merged[id] = jsonbinData ? mergePublicIpoRecords(rec, jsonbinData[id]) : rec;
            }
        }
        if (jsonbinData) {
            for (const [id, rec] of Object.entries(jsonbinData)) {
                if (!merged[id] && rec && typeof rec === 'object') merged[id] = rec;
            }
        }
        if (Object.keys(merged).length > 0) {
            const visible = includeUnpublished ? merged : filterPublishedIpos(merged);
            localStorage.setItem(MASTER_IPO_KEY, JSON.stringify(filterPublishedIpos(merged)));
            return visible;
        }
    }

    try {
        let localData = JSON.parse(localStorage.getItem(MASTER_IPO_KEY));
        if (localData && typeof localData === 'object' && Object.keys(localData).length > 0) {
            return includeUnpublished ? localData : filterPublishedIpos(localData);
        }
    } catch (err) {
        console.error("Local storage parse error:", err);
    }

    // Default Fallback
    localStorage.setItem(MASTER_IPO_KEY, JSON.stringify(initialDefaultData));
    return initialDefaultData;
}

// ==========================================
// 3. HELPER UTILITY FUNCTIONS
// ==========================================
function formatDateReadable(dateStr) {
    if (!dateStr) return 'N/A';
    const d = new Date(dateStr);
    if (isNaN(d)) return dateStr;
    const options = { day: '2-digit', month: 'short', year: 'numeric' };
    return d.toLocaleDateString('en-GB', options);
}

function formatFaceValue(val) {
    if (!val) return '₹10 per share';
    let valStr = val.toString().trim();
    if (valStr.includes('per share') || valStr.includes('₹')) {
        return valStr;
    }
    return `₹${valStr} per share`;
}

function formatIssueSizeWithAmount(rawVal, price) {
    if (!rawVal || rawVal === 'N/A' || rawVal === '-') return 'N/A';
    let str = rawVal.toString().trim();
    if (str.toLowerCase() === 'nil') return 'Nil';

    // 1. If it already has both shares and ₹ amount:
    // e.g. "27,00,00,000 shares (agg. up to ₹30,213 Cr)" or "1,19,00,000 shares of ₹2 (agg. up to ₹113 Cr)"
    if (/\d[\d,]*\s*shares/i.test(str) && /₹/i.test(str)) {
        return str.replace(/\s+/g, ' ');
    }

    // 2. If it is purely numeric shares (e.g. "270000000" or "27,00,00,000" or "27,00,00,000 shares")
    let cleanNumberStr = str.replace(/shares?/i, '').replace(/,/g, '').trim();
    if (/^\d+(\.\d+)?$/.test(cleanNumberStr)) {
        let sharesNum = Math.round(parseFloat(cleanNumberStr));
        let formattedShares = sharesNum.toLocaleString('en-IN');
        let cutOff = parseFloat(price) || 0;
        if (cutOff > 0 && sharesNum > 0) {
            let totalCr = (sharesNum * cutOff) / 10000000;
            let crStr = (totalCr >= 100 && totalCr % 1 === 0) ? totalCr.toLocaleString('en-IN') : totalCr.toFixed(2);
            return `${formattedShares} shares (agg. up to ₹${crStr} Cr)`;
        }
        return `${formattedShares} shares`;
    }

    // 3. If it only has amount, e.g. "₹30,213 Cr" or "₹680.00 Cr" or "[.] shares (agg. up to ₹30,213 Cr)"
    // If cutOff price is available, calculate the shares count!
    const crMatch = str.match(/₹?\s*([\d,]+(?:\.\d+)?)\s*(?:Cr|crore)?/i);
    let cutOff = parseFloat(price) || 0;
    if (crMatch && cutOff > 0) {
        let crVal = parseFloat(crMatch[1].replace(/,/g, ''));
        if (crVal > 0) {
            let totalRupees = crVal * 10000000;
            let calculatedShares = Math.round(totalRupees / cutOff);
            if (calculatedShares > 0) {
                let formattedShares = calculatedShares.toLocaleString('en-IN');
                let crFormatted = (crVal >= 100 && crVal % 1 === 0) ? crVal.toLocaleString('en-IN') : crVal;
                return `${formattedShares} shares (agg. up to ₹${crFormatted} Cr)`;
            }
        }
    }

    return str;
}

function getResolvedIssuePrice(ipo) {
    let price = parseFloat(ipo?.cutOff) || 0;
    if (price <= 0 && ipo?.priceBand) {
        const nums = String(ipo.priceBand).replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
        if (nums && nums.length > 0) {
            price = parseFloat(nums[nums.length - 1]) || 0;
        }
    }
    return price;
}

function formatUnlistedPriceHtml(ipo, options = {}) {
    const mainFontSize = options.fontSize || '13px';
    const pctFontSize = options.pctFontSize || '11px';

    if (!ipo || ipo.gmp === null || ipo.gmp === undefined) {
        return `<span style="color: #94a3b8; font-weight: 600; font-size: ${mainFontSize};">-</span>`;
    }
    const str = ipo.gmp.toString().trim();
    if (str === '' || str === '-' || str === '--' || str.toLowerCase() === 'n/a' || str === '+') {
        return `<span style="color: #94a3b8; font-weight: 600; font-size: ${mainFontSize};">-</span>`;
    }

    const clean = str.replace(/₹/g, '').replace(/,/g, '').trim();
    const gmpNum = parseFloat(clean);
    if (isNaN(gmpNum) || gmpNum === 0) {
        return `<span style="color: #94a3b8; font-weight: 600; font-size: ${mainFontSize};">-</span>`;
    }

    const issuePrice = getResolvedIssuePrice(ipo);
    if (issuePrice <= 0) {
        return `<span style="color: #94a3b8; font-weight: 600; font-size: ${mainFontSize};">-</span>`;
    }

    const unlistedPrice = Math.round((issuePrice + gmpNum) * 100) / 100;
    const pctVal = (gmpNum / issuePrice) * 100;
    const pctRounded = Math.round(pctVal * 10) / 10;
    const pctDisplay = Number.isInteger(pctRounded) ? `${pctRounded}%` : `${pctRounded.toFixed(1)}%`;
    const priceDisplay = `₹${unlistedPrice.toLocaleString('en-IN')}`;

    if (gmpNum > 0) {
        return `<span style="color: #16a34a; font-weight: 700; font-size: ${mainFontSize};">${priceDisplay}</span> <span style="font-size: ${pctFontSize}; color: #16a34a; font-weight: 600;">(+${pctDisplay})</span>`;
    }
    return `<span style="color: #dc2626; font-weight: 700; font-size: ${mainFontSize};">${priceDisplay}</span> <span style="font-size: ${pctFontSize}; color: #dc2626; font-weight: 600;">(${pctDisplay})</span>`;
}

function formatGmpBadge(gmpVal, ipo = null) {
    if (ipo) return formatUnlistedPriceHtml({ ...ipo, gmp: gmpVal });
    if (gmpVal === null || gmpVal === undefined) {
        return `<span style="color: #94a3b8; font-weight: 600; font-size: 13px;">-</span>`;
    }
    const str = gmpVal.toString().trim();
    if (str === '' || str === '-' || str === '--' || str.toLowerCase() === 'n/a' || str === '+') {
        return `<span style="color: #94a3b8; font-weight: 600; font-size: 13px;">-</span>`;
    }

    const clean = str.replace(/₹/g, '').replace(/,/g, '').trim();
    const num = parseFloat(clean);
    if (isNaN(num) || num === 0) {
        return `<span style="color: #94a3b8; font-weight: 600; font-size: 13px;">-</span>`;
    }

    if (num > 0) {
        return `<span style="color: #16a34a; font-weight: 700; font-size: 13.5px;">+${num}</span>`;
    }
    return `<span style="color: #dc2626; font-weight: 700; font-size: 13.5px;">${num}</span>`;
}

function parseLocalIsoDate(dateStr) {
    if (!dateStr) return null;
    const s = String(dateStr).trim();
    const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(s) ? `${s}T00:00:00` : s);
    if (Number.isNaN(d.getTime())) return null;
    d.setHours(0, 0, 0, 0);
    return d;
}

function getIpoStatus(openStr, closeStr, allotStr, listStr, isAllotmentOut) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const openDate = parseLocalIsoDate(openStr);
    const closeDate = parseLocalIsoDate(closeStr);
    const allotDate = parseLocalIsoDate(allotStr);
    const listDate = parseLocalIsoDate(listStr);

    // ૧. લિસ્ટિંગ તારીખ વીતી ગઈ હોય તો 'Listed'
    if (listDate && today > listDate) {
        return { text: "Listed", class: "status-listed-slate", rowClass: "row-neutral" };
    }

    // ૨. લિસ્ટિંગનો દિવસ હોય તો 'Listing Today'
    if (listDate && today.getTime() === listDate.getTime()) {
        return { text: "Listing Today 🚀", class: "status-listing-indigo", rowClass: "row-neutral" };
    }

    // ૩. લિસ્ટિંગ પહેલાં જો અલોટમેન્ટ જાહેર થઈ ગયું હોય (Checkbox Tick હોય)
    if (isAllotmentOut === true) {
        return { text: "Allotment Out 🎉", class: "status-allotment-parrot", rowClass: "row-neutral" };
    }

    // ૪. ક્લોઝિંગનો દિવસ (ક્લોઝ ડેટના દિવસે રાત્રે 12:00 વાગ્યાથી આખો દિવસ 'Closing Today')
    if (closeDate && today.getTime() === closeDate.getTime()) {
        return { text: "Closing Today ⏳", class: "status-closing-today", rowClass: "row-live" };
    }

    // ૫. Bidding ચાલુ હોય (ઓપન ડેટથી ક્લોઝ ડેટ પહેલાં સુધી 'Live')
    if (openDate && closeDate && today >= openDate && today < closeDate) {
        return { text: "🔴 Live", class: "status-live-green", rowClass: "row-live" };
    }

    // ૫b. આજે અલોટમેન્ટનો દિવસ હોય અને હજુ અલોટમેન્ટ જાહેર ન થયું હોય તો 'Allotment Today ⏳'
    if (allotDate && today.getTime() === allotDate.getTime()) {
        return { text: "Allotment Today ⏳", class: "status-allotment-today", rowClass: "row-allotment-today" };
    }

    // ૬. ક્લોઝ થઈ ગયા પછી લિસ્ટિંગ સુધી 'Allotment Waiting'
    if (closeDate && today > closeDate && (!listDate || today < listDate)) {
        return { text: "Allotment Waiting", class: "status-waiting-amber", rowClass: "row-neutral" };
    }

    // ૭. ઓપન ડેટ પહેલાંનો સમય 'Upcoming'
    if (openDate && today < openDate) {
        return { text: "Upcoming", class: "status-upcoming-orange", rowClass: "row-upcoming" };
    }

    return { text: "Upcoming", class: "status-upcoming-orange", rowClass: "row-upcoming" };
}

function calculateTimelineProgress(openStr, closeStr, allotStr, listStr, isAllotmentOut = false) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const openDate = openStr ? new Date(openStr) : null;
    const closeDate = closeStr ? new Date(closeStr) : null;
    const allotDate = allotStr ? new Date(allotStr) : null;
    const listDate = listStr ? new Date(listStr) : null;

    if (openDate) openDate.setHours(0, 0, 0, 0);
    if (closeDate) closeDate.setHours(0, 0, 0, 0);
    if (allotDate) allotDate.setHours(0, 0, 0, 0);
    if (listDate) listDate.setHours(0, 0, 0, 0);

    let openStatus = "upcoming", closeStatus = "upcoming", allotStatus = "upcoming", listStatus = "upcoming";
    let progressPercent = "0%";

    // ૧. Upcoming (આજે ઓપન ડેટ પહેલાંનો દિવસ છે)
    if (openDate && today < openDate) {
        openStatus = "active pulsing upcoming";
        closeStatus = "upcoming";
        allotStatus = "upcoming";
        listStatus = "upcoming";
        progressPercent = "0%";
    }
    // ૨. Live / Bidding ચાલુ છે (ઓપન ડેટથી ક્લોઝ ડેટ સુધી)
    else if (openDate && closeDate && today >= openDate && today <= closeDate) {
        openStatus = "completed";
        closeStatus = "active pulsing";
        allotStatus = "upcoming";
        listStatus = "upcoming";
        progressPercent = "33.33%";
    }
    // ૩. ક્લોઝ થઈ ગયું છે અને અલોટમેન્ટ ડેટ/સ્ટેટસ ની રાહ જોવાઈ રહી છે
    else if (closeDate && today > closeDate && !isAllotmentOut && (!allotDate || today < allotDate)) {
        openStatus = "completed";
        closeStatus = "completed";
        allotStatus = "active pulsing";
        listStatus = "upcoming";
        progressPercent = "66.66%";
    }
    // ૪. અલોટમેન્ટ જાહેર થઈ ગયું છે (અથવા તારીખ આવી ગઈ છે) અને લિસ્ટિંગની રાહ છે
    else if ((isAllotmentOut || (allotDate && today >= allotDate)) && (!listDate || today < listDate)) {
        openStatus = "completed";
        closeStatus = "completed";
        allotStatus = "completed";
        listStatus = "active pulsing";
        progressPercent = "100%";
    }
    // ૫. લિસ્ટિંગ થઈ ગયું (Listed)
    else if (listDate && today >= listDate) {
        openStatus = "completed";
        closeStatus = "completed";
        allotStatus = "completed";
        listStatus = "completed";
        progressPercent = "100%";
    }
    // ૬. સામાન્ય ફોલબેક
    else {
        openStatus = "completed";
        closeStatus = "completed";
        allotStatus = "active pulsing";
        listStatus = "upcoming";
        progressPercent = "66.66%";
    }

    return { openStatus, closeStatus, allotStatus, listStatus, progressPercent };
}

// ==========================================
// 4. HOME PAGE LOGIC (Cloud Connected with Pagination & Page Size Control)
// ==========================================
let currentHomeFilter = 'all';
let homeCurrentPage = 1;
let homePageSize = parseInt(localStorage.getItem('live_ipo_home_page_size')) || 50; // બાય ડિફોલ્ટ ૫૦ IPO
let homeSearchQuery = '';

async function loadHomeIpoTable(filterType = currentHomeFilter) {
    const tableBody = document.getElementById('homeTableBody');
    if (!tableBody) return;

    currentHomeFilter = filterType;
    let dbData = await getMasterIpoData();
    window.__LIVEIPO_MASTER_IPOS__ = dbData;
    window.dispatchEvent(new CustomEvent('live_ipo_master_loaded', { detail: dbData }));
    tableBody.innerHTML = '';

    // તારીખ મુજબ સોર્ટિંગ: સૌથી લેટેસ્ટ Open / Close ડેટ ધરાવતા IPO સૌથી ઉપર (Top) આવશે
    const ipoList = Object.keys(dbData).map(key => dbData[key]).filter(Boolean);
    ipoList.sort((a, b) => {
        const timeA = new Date(a.openDate || a.closeDate || 0).getTime();
        const timeB = new Date(b.openDate || b.closeDate || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        const closeA = new Date(a.closeDate || 0).getTime();
        const closeB = new Date(b.closeDate || 0).getTime();
        return closeB - closeA;
    });

    // કેટેગરી અને સર્ચ ફિલ્ટર
    let filteredList = ipoList.filter(ipo => {
        const ipoType = (ipo.type || 'Mainboard').trim().toLowerCase();
        if (filterType === 'mainboard' && !ipoType.includes('main')) return false;
        if (filterType === 'sme' && !ipoType.includes('sme')) return false;

        if (homeSearchQuery) {
            const q = homeSearchQuery.toLowerCase();
            const nameMatch = ipo.name && ipo.name.toLowerCase().includes(q);
            const idMatch = ipo.id && ipo.id.toLowerCase().includes(q);
            if (!nameMatch && !idMatch) return false;
        }
        return true;
    });

    const totalFiltered = filteredList.length;
    let totalPages = Math.ceil(totalFiltered / homePageSize);
    if (totalPages < 1) totalPages = 1;
    if (homeCurrentPage > totalPages) homeCurrentPage = totalPages;
    if (homeCurrentPage < 1) homeCurrentPage = 1;

    const startIndex = (homeCurrentPage - 1) * homePageSize;
    const endIndex = Math.min(startIndex + homePageSize, totalFiltered);
    const pageItems = filteredList.slice(startIndex, endIndex);

    if (pageItems.length === 0) {
        tableBody.innerHTML = `<tr><td colspan="12" style="text-align: center; color: #64748b; padding: 30px; font-size: 14px;">આ કેટેગરીમાં હાલ કોઈ IPO ઉપલબ્ધ નથી.</td></tr>`;
    } else {
        pageItems.forEach(ipo => {
            const logoVal = ipo.logo ? ipo.logo.trim() : '';
            
            let logoHtml = '';
            const safeFallbackCode = String(ipo.id || 'IPO').replace(/[^a-zA-Z0-9]/g, '').slice(0, 6) || 'IPO';
            if (logoVal.startsWith("http://") || logoVal.startsWith("https://") || logoVal.startsWith("data:image/")) {
                logoHtml = `<div style="background: #ffffff; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 6px; border: 1px solid #e2e8f0; overflow: hidden; margin: 0 auto;"><img src="${logoVal}" alt="${safeFallbackCode}" style="width: 100%; height: 100%; object-fit: contain;" onerror="this.onerror=null;this.parentElement.style.cssText='background:#eff6ff;width:32px;height:32px;display:flex;align-items:center;justify-content:center;border-radius:6px;border:1px solid #bfdbfe;font-weight:700;color:#1e3a8a;font-size:9px;margin:0 auto;';this.parentElement.textContent='${safeFallbackCode}';"></div>`;
            } else {
                logoHtml = `<div style="background: #ffffff; width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; border-radius: 6px; border: 1px solid #e2e8f0; font-weight: bold; color: #1e3a8a; font-size: 9.5px; margin: 0 auto;">${logoVal || safeFallbackCode}</div>`;
            }

            const statusObj = getIpoStatus(ipo.openDate, ipo.closeDate, ipo.allotmentDate, ipo.listingDate, ipo.isAllotmentOut);

            const today = new Date();
            today.setHours(0, 0, 0, 0);
            const allotDate = ipo.allotmentDate ? new Date(ipo.allotmentDate) : null;
            if (allotDate) allotDate.setHours(0, 0, 0, 0);

            let homeAllotmentHtml = '';
            if (ipo.isAllotmentOut === true || (allotDate && today >= allotDate)) {
                const regLink = ipo.registrarUrl || (ipo.regWeb ? `https://${ipo.regWeb}` : '#');
                homeAllotmentHtml = `<a href="${regLink}" target="_blank" onclick="event.stopPropagation();" style="background-color: #16a34a; color: #ffffff; text-decoration: none; padding: 3.5px 8px; border-radius: 5px; font-size: 10.5px; font-weight: 600; display: inline-block;">🔍 Check</a>`;
            } else {
                homeAllotmentHtml = `<span style="color: #c2410c; background-color: #ffedd5; padding: 2px 6px; border-radius: 4px; font-size: 10px; font-weight: 700;">Waiting</span>`;
            }

            let totalOff = 0, totalApp = 0;
            if (ipo.subShares) {
                ipo.subShares.forEach(row => {
                    if (row.cat !== "B-NII(₹10L+)" && row.cat !== "S-NII(₹2-10L)") {
                        totalOff += (row.off || 0);
                        totalApp += (row.app || 0);
                    }
                });
            }
            let overallSubTimes = totalOff > 0 ? (totalApp / totalOff).toFixed(2) + 'x' : '0.00x';

            tableBody.innerHTML += `
                <tr class="${statusObj.rowClass}" onclick="window.location.href='ipo-detail.html?id=${ipo.id}'">
                    <td style="padding: 6px 8px; text-align: center;">${logoHtml}</td>
                    <td class="ipo-name-cell" style="text-align: left; padding: 6px 12px;">
                        <a href="ipo-detail.html?id=${ipo.id}" onclick="event.stopPropagation();" style="text-decoration: none; text-align: left;">
                            <strong style="color: #1d4ed8; display: block; cursor: pointer; text-align: left; margin-bottom: 2px; font-size: 12.5px;">${ipo.name}</strong>
                        </a>
                        <span style="background: #f1f5f9; color: #475569; padding: 1px 5px; border-radius: 4px; font-size: 10px; display: inline-block;">${ipo.type || 'Mainboard'}</span>
                    </td>
                    <td style="text-align: center; padding: 6px 8px; font-size: 12px;">${formatDateReadable(ipo.openDate)}</td>
                    <td style="text-align: center; padding: 6px 8px; font-size: 12px;">${formatDateReadable(ipo.closeDate)}</td>
                    <td style="text-align: center; padding: 6px 8px; font-size: 12px;">${formatDateReadable(ipo.allotmentDate)}</td>
                    <td style="text-align: center; padding: 6px 8px; font-size: 12px;">${formatDateReadable(ipo.listingDate)}</td>
                    <td style="text-align: center; font-weight: bold; padding: 6px 8px; font-size: 12px;">₹${ipo.priceBand}</td>
                    <td style="text-align: center; padding: 6px 8px; font-size: 12px;">${ipo.lotSize}</td>
                    <td style="text-align: center; padding: 6px 8px;">
                        ${formatUnlistedPriceHtml(ipo)}
                    </td>
                    <td style="text-align: center; font-weight: 600; color: #1e293b; padding: 6px 8px; font-size: 12px;">${overallSubTimes}</td>
                    <td style="text-align: center; padding: 6px 8px;">${homeAllotmentHtml}</td>
                    <td style="text-align: center; padding: 6px 8px;">
                        <span class="${statusObj.class}">${statusObj.text}</span>
                    </td>
                </tr>
            `;
        });
    }

    // ફ્રન્ટ પેજ પેજિનેશન કંટ્રોલ અને માહિતી અપડેટ
    const infoEl = document.getElementById('homePaginationInfo');
    if (infoEl) {
        if (totalFiltered === 0) {
            infoEl.innerText = 'Showing 0 of 0 IPOs';
        } else {
            infoEl.innerText = `Showing ${startIndex + 1} to ${endIndex} of ${totalFiltered} IPOs (Page ${homeCurrentPage} of ${totalPages})`;
        }
    }

    const controlsEl = document.getElementById('homePaginationControls');
    if (controlsEl) {
        if (totalPages <= 1) {
            controlsEl.innerHTML = '';
        } else {
            let btnsHtml = '';
            btnsHtml += `<button type="button" onclick="setHomePage(1)" ${homeCurrentPage === 1 ? 'disabled' : ''} title="First Page">⏮ First</button>`;
            btnsHtml += `<button type="button" onclick="setHomePage(${homeCurrentPage - 1})" ${homeCurrentPage === 1 ? 'disabled' : ''} title="Previous Page">◀ Prev</button>`;

            const maxVisible = 5;
            let startP = Math.max(1, homeCurrentPage - Math.floor(maxVisible / 2));
            let endP = Math.min(totalPages, startP + maxVisible - 1);
            if (endP - startP + 1 < maxVisible) {
                startP = Math.max(1, endP - maxVisible + 1);
            }

            for (let p = startP; p <= endP; p++) {
                btnsHtml += `<button type="button" class="${p === homeCurrentPage ? 'active' : ''}" onclick="setHomePage(${p})">${p}</button>`;
            }

            btnsHtml += `<button type="button" onclick="setHomePage(${homeCurrentPage + 1})" ${homeCurrentPage === totalPages ? 'disabled' : ''} title="Next Page">Next ▶</button>`;
            btnsHtml += `<button type="button" onclick="setHomePage(${totalPages})" ${homeCurrentPage === totalPages ? 'disabled' : ''} title="Last Page">Last ⏭</button>`;

            controlsEl.innerHTML = btnsHtml;
        }
    }

    // પેજ સાઇઝ ડ્રોપડાઉન સિન્ક
    const sizeSelect = document.getElementById('homePageSizeSelect');
    if (sizeSelect && sizeSelect.value !== String(homePageSize)) {
        sizeSelect.value = String(homePageSize);
    }
}

function filterHomeIpos(type, event) {
    if (event) event.preventDefault();
    currentHomeFilter = type;
    homeCurrentPage = 1;

    const buttons = document.querySelectorAll('.hero-card .filter-buttons .filter-btn');
    buttons.forEach(btn => btn.classList.remove('active-btn'));

    if (event && event.currentTarget) {
        event.currentTarget.classList.add('active-btn');
    }

    const searchInput = document.getElementById('ipoSearchInput');
    if (searchInput) searchInput.value = '';
    homeSearchQuery = '';

    loadHomeIpoTable(type);
}

function filterIpoTable() {
    const input = document.getElementById('ipoSearchInput');
    homeSearchQuery = input ? input.value.trim() : '';
    homeCurrentPage = 1;
    loadHomeIpoTable(currentHomeFilter);
}

function changeHomePageSize(val) {
    homePageSize = parseInt(val) || 50;
    localStorage.setItem('live_ipo_home_page_size', homePageSize);
    homeCurrentPage = 1;
    loadHomeIpoTable(currentHomeFilter);
}

function setHomePage(pageNum) {
    homeCurrentPage = pageNum;
    loadHomeIpoTable(currentHomeFilter);
    const tableEl = document.querySelector('.card-detail');
    if (tableEl) tableEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

// ==========================================
// 5. IPO CALENDAR PAGE LOGIC (Cloud Connected)
// ==========================================
async function loadCalendarTable(filterType = 'all') {
    const tableBody = document.getElementById('calendarTableBody');
    if (!tableBody) return;

    let dbData = await getMasterIpoData();
    tableBody.innerHTML = '';

    const ipoList = Object.keys(dbData).map(key => dbData[key]).filter(Boolean);
    ipoList.sort((a, b) => {
        const timeA = new Date(a.openDate || a.closeDate || 0).getTime();
        const timeB = new Date(b.openDate || b.closeDate || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        return new Date(b.closeDate || 0).getTime() - new Date(a.closeDate || 0).getTime();
    });

    ipoList.forEach(ipo => {
        const statusObj = getIpoStatus(ipo.openDate, ipo.closeDate, ipo.allotmentDate, ipo.listingDate, ipo.isAllotmentOut);
        
        let matchesFilter = true;
        const today = new Date();
        today.setHours(0,0,0,0);
        const openDate = new Date(ipo.openDate);
        const closeDate = new Date(ipo.closeDate);

        if (filterType === 'live') {
            matchesFilter = (today >= openDate && today <= closeDate);
        } else if (filterType === 'upcoming') {
            matchesFilter = (today < openDate);
        } else if (filterType === 'closed') {
            matchesFilter = (today > closeDate);
        }

        if (matchesFilter) {
            tableBody.innerHTML += `
                <tr>
                    <td style="text-align: left; padding: 12px;">
                        <a href="ipo-detail.html?id=${ipo.id}" style="text-decoration: none;">
                            <strong style="color: #1d4ed8; display: block; cursor: pointer;">${ipo.name}</strong>
                        </a>
                        <span style="background: #f1f5f9; color: #475569; padding: 2px 6px; border-radius: 4px; font-size: 11px;">${ipo.type || 'Mainboard'}</span>
                    </td>
                    <td style="text-align: center;">
                        <span class="${statusObj.class}" style="padding: 4px 10px; border-radius: 20px; font-size: 11.5px; font-weight: 700; display: inline-block;">${statusObj.text}</span>
                    </td>
                    <td style="text-align: center;">${formatDateReadable(ipo.openDate)}</td>
                    <td style="text-align: center;">${formatDateReadable(ipo.closeDate)}</td>
                    <td style="text-align: center;">${formatDateReadable(ipo.allotmentDate)}</td>
                    <td style="text-align: center;">${formatDateReadable(ipo.listingDate)}</td>
                    <td style="text-align: center; font-weight: bold;">₹${ipo.priceBand}</td>
                    <td style="text-align: center;">
                        <a href="ipo-detail.html?id=${ipo.id}" class="view-details-btn" style="background-color: #1d4ed8; color: #ffffff; text-decoration: none; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; display: inline-block; white-space: nowrap;">View Details →</a>
                    </td>
                </tr>
            `;
        }
    });
}

function filterCalendar(type) {
    const buttons = document.querySelectorAll('.hero-card .filter-buttons button, .hero-card .filter-buttons a');
    buttons.forEach(btn => {
        btn.classList.remove('active-btn');
        btn.style.background = '#ffffff';
        btn.style.color = '#334155';
        btn.style.borderColor = '#cbd5e1';
    });

    if (window.event && window.event.currentTarget) {
        const clickedBtn = window.event.currentTarget;
        clickedBtn.classList.add('active-btn');
        clickedBtn.style.background = '#1d4ed8';
        clickedBtn.style.color = '#fff';
        clickedBtn.style.borderColor = '#1d4ed8';
    }

    loadCalendarTable(type);
}

// ==========================================
// 6. IPO DETAIL PAGE LOGIC (Cloud Connected)
// ==========================================
async function loadDynamicIpoDetails() {
    const urlParams = new URLSearchParams(window.location.search);
    const requestedId = urlParams.get('id');
    let ipoId = requestedId;

    let dbData = await getMasterIpoData();
    if (requestedId && !dbData[requestedId]) {
        if (document.getElementById('d_name')) document.getElementById('d_name').innerText = 'IPO Not Published Yet';
        if (document.getElementById('d_about')) document.getElementById('d_about').innerText = 'This IPO is currently saved as a draft or is unavailable.';
        return;
    }
    if (!ipoId || !dbData[ipoId]) {
        ipoId = Object.keys(dbData)[0];
    }

    const ipo = dbData[ipoId];
    if (!ipo) return;

    window.__currentIpoDetailObj = ipo;
    const allotShareBtn = document.getElementById('btnShareAllotmentOut');
    if (allotShareBtn) {
        allotShareBtn.style.display = ipo.isAllotmentOut === true ? 'inline-flex' : 'none';
    }
    const listingShareBtn = document.getElementById('btnShareListingPoster');
    if (listingShareBtn) {
        const listOpenPx = Number(ipo.listingPriceNse) || Number(ipo.listingPriceBse) || 0;
        const baseOfferPx = getResolvedIssuePrice(ipo);
        if (listOpenPx > 0 && baseOfferPx > 0) {
            const isGain = listOpenPx >= baseOfferPx;
            listingShareBtn.style.display = 'inline-flex';
            listingShareBtn.style.background = isGain ? 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)' : 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)';
            listingShareBtn.style.color = '#ffffff';
            listingShareBtn.style.borderColor = isGain ? '#0369a1' : '#b91c1c';
        } else {
            listingShareBtn.style.display = 'none';
        }
    }

    const lotSizeNum = ipo.lotRaw || parseInt(ipo.lotSize) || 26;
    const cutOffPrice = ipo.cutOff || 0;
    const minInvestCalc = cutOffPrice * lotSizeNum;

    let retailLotCount = (ipo.customLots && ipo.customLots[0]) ? parseInt(ipo.customLots[0].lot) || 1 : 1;
    let hniLotCount = (ipo.customLots && ipo.customLots[1]) ? parseInt(ipo.customLots[1].lot) || 14 : 14;

    let retailTotalShares = retailLotCount * lotSizeNum;
    let hniTotalShares = hniLotCount * lotSizeNum;

    const logoWrap = document.getElementById('d_logo_wrap');
    if (logoWrap) {
        window.__currentIpoLogoBase64 = null;
        let logoVal = ipo.logo ? ipo.logo.trim() : '';
        if (logoVal.includes('_next/image/?url=')) {
            try {
                const u = new URL(logoVal);
                const inner = u.searchParams.get('url');
                if (inner) logoVal = inner;
            } catch (_) {}
        }
        const safeFallbackLabel = (ipo.id || 'IPO').replace(/['"<>&]/g, '').slice(0, 6);
        if (logoVal.startsWith("http://") || logoVal.startsWith("https://") || logoVal.startsWith("data:image/")) {
            logoWrap.innerHTML = `<img src="${logoVal}" alt="Logo" onerror="this.parentElement.innerText='${safeFallbackLabel}'">`;
            if (logoVal.startsWith("data:image/")) {
                window.__currentIpoLogoBase64 = logoVal;
            } else if (logoVal.startsWith("http")) {
                convertImageUrlToBase64(logoVal).then(b64 => {
                    if (b64) {
                        window.__currentIpoLogoBase64 = b64;
                        const img = logoWrap.querySelector('img');
                        if (img) img.src = b64;
                    }
                }).catch(() => {});
            }
        } else {
            logoWrap.innerText = logoVal || ipo.id || "IPO";
        }
    }

    if (document.getElementById('d_name')) document.getElementById('d_name').innerText = ipo.name || "IPO Details";
    if (document.getElementById('d_type')) document.getElementById('d_type').innerText = (ipo.type || "Mainboard") + " IPO";
    if (document.getElementById('d_about')) document.getElementById('d_about').innerText = ipo.about || "No description available.";

    const openStr = formatDateReadable(ipo.openDate);
    const closeStr = formatDateReadable(ipo.closeDate);
    const allotStr = formatDateReadable(ipo.allotmentDate);
    const listStr = formatDateReadable(ipo.listingDate);

    if (document.getElementById('d_dates')) document.getElementById('d_dates').innerText = `${openStr} to ${closeStr}`;
    if (document.getElementById('d_priceband')) document.getElementById('d_priceband').innerText = ipo.priceBand ? `₹${ipo.priceBand}` : 'N/A';

    const timeline = calculateTimelineProgress(ipo.openDate, ipo.closeDate, ipo.allotmentDate, ipo.listingDate, ipo.isAllotmentOut);
    const progressEl = document.getElementById('d_progress');
    if (progressEl) progressEl.style.width = timeline.progressPercent;

    const timelineStepsEl = document.getElementById('d_timeline_steps');
    if (timelineStepsEl) {
        const renderCircle = (status) => {
            if (status.includes('upcoming')) return '';
            if (status.includes('completed') || status.includes('pulsing') || status.includes('active')) return '✓';
            return '';
        };

        timelineStepsEl.innerHTML = `
            <div class="step-node ${timeline.openStatus}"><div class="node-circle">${renderCircle(timeline.openStatus)}</div><div class="node-label">Open</div><div class="node-date">${openStr ? openStr.slice(0, 6) : '-'}</div></div>
            <div class="step-node ${timeline.closeStatus}"><div class="node-circle">${renderCircle(timeline.closeStatus)}</div><div class="node-label">Close</div><div class="node-date">${closeStr ? closeStr.slice(0, 6) : '-'}</div></div>
            <div class="step-node ${timeline.allotStatus}"><div class="node-circle">${renderCircle(timeline.allotStatus)}</div><div class="node-label">Allotment</div><div class="node-date">${allotStr ? allotStr.slice(0, 6) : '-'}</div></div>
            <div class="step-node ${timeline.listStatus}"><div class="node-circle">${renderCircle(timeline.listStatus)}</div><div class="node-label">Listing</div><div class="node-date">${listStr ? listStr.slice(0, 6) : '-'}</div></div>
        `;
    }

    if (document.getElementById('t_open')) document.getElementById('t_open').innerText = openStr;
    if (document.getElementById('t_close')) document.getElementById('t_close').innerText = closeStr;
    if (document.getElementById('t_allotment')) document.getElementById('t_allotment').innerText = allotStr;
    if (document.getElementById('t_listing')) document.getElementById('t_listing').innerText = listStr;

    if (document.getElementById('k_priceband')) document.getElementById('k_priceband').innerText = ipo.priceBand ? `₹${ipo.priceBand}` : 'N/A';
    if (document.getElementById('k_cutoff')) document.getElementById('k_cutoff').innerText = cutOffPrice ? `₹${cutOffPrice} per share` : 'N/A';
    if (document.getElementById('k_lotsize')) document.getElementById('k_lotsize').innerText = lotSizeNum.toLocaleString('en-IN') + " Shares";
    if (document.getElementById('k_mininvest')) document.getElementById('k_mininvest').innerText = minInvestCalc ? `₹${minInvestCalc.toLocaleString('en-IN')}` : ipo.minInvestment || 'N/A';
    if (document.getElementById('k_facevalue')) document.getElementById('k_facevalue').innerText = formatFaceValue(ipo.faceValue);
    if (document.getElementById('k_empdiscount')) document.getElementById('k_empdiscount').innerText = ipo.empDiscount || "Nil";
    
    if (document.getElementById('k_totalsize')) document.getElementById('k_totalsize').innerText = formatIssueSizeWithAmount(ipo.totalSize, cutOffPrice);
    if (document.getElementById('k_freshissue')) document.getElementById('k_freshissue').innerText = formatIssueSizeWithAmount(ipo.freshIssue, cutOffPrice);
    if (document.getElementById('k_ofs')) document.getElementById('k_ofs').innerText = formatIssueSizeWithAmount(ipo.ofs, cutOffPrice);
    if (document.getElementById('k_listingat')) document.getElementById('k_listingat').innerText = ipo.listingAt || "BSE, NSE";

    if (document.getElementById('l_date')) document.getElementById('l_date').innerText = listStr;
    if (document.getElementById('l_bse')) document.getElementById('l_bse').innerText = ipo.bseCode || 'N/A';
    if (document.getElementById('l_nse')) document.getElementById('l_nse').innerText = ipo.nseCode || 'N/A';
    if (document.getElementById('l_isin')) document.getElementById('l_isin').innerText = ipo.isinCode || 'N/A';
    if (document.getElementById('l_price')) document.getElementById('l_price').innerText = cutOffPrice ? `₹${cutOffPrice}` : 'N/A';
    if (document.getElementById('l_lotsize')) document.getElementById('l_lotsize').innerText = lotSizeNum.toLocaleString('en-IN') + " Shares";
    if (document.getElementById('l_expprice')) document.getElementById('l_expprice').innerText = ipo.expectedListingPrice || ipo.estPrice || 'N/A';
    if (document.getElementById('l_profit')) document.getElementById('l_profit').innerText = ipo.bookProfit || 'N/A';
    if (document.getElementById('l_stoploss')) document.getElementById('l_stoploss').innerText = ipo.stopLoss || 'N/A';

    const bindOfferDocButton = (elId, url, emptyTitle) => {
        const el = document.getElementById(elId);
        if (!el) return;
        const cleanUrl = String(url || '').trim();
        if (cleanUrl && cleanUrl !== '#') {
            el.href = /^https?:\/\//i.test(cleanUrl) ? cleanUrl : `https://${cleanUrl}`;
            el.setAttribute('target', '_blank');
            el.setAttribute('rel', 'noopener noreferrer');
            el.classList.remove('is-unavailable');
            el.removeAttribute('aria-disabled');
            el.title = 'Open PDF in new tab (View / Download)';
            el.onclick = null;
        } else {
            el.removeAttribute('href');
            el.classList.add('is-unavailable');
            el.setAttribute('aria-disabled', 'true');
            el.title = emptyTitle;
            el.onclick = (e) => {
                e.preventDefault();
                alert(emptyTitle);
                return false;
            };
        }
    };
    const drhpRhpUrl = ipo.rhpLink || ipo.drhpLink || '';
    bindOfferDocButton('doc_drhp_rhp', drhpRhpUrl, 'DRHP / RHP PDF link is not available yet.');
    bindOfferDocButton('doc_anchor', ipo.anchorLink || '', 'Anchor Investors List PDF link is not available yet.');

    const val = ipo.valuation || {};
    if (document.getElementById('v_eps')) document.getElementById('v_eps').innerText = val.eps || 'N/A';
    if (document.getElementById('v_pe')) document.getElementById('v_pe').innerText = val.pe || 'N/A';
    if (document.getElementById('v_ronw')) document.getElementById('v_ronw').innerText = val.ronw || 'N/A';
    if (document.getElementById('v_nav')) document.getElementById('v_nav').innerText = val.nav || 'N/A';
    if (document.getElementById('v_ebitda')) document.getElementById('v_ebitda').innerText = val.ebitdaMargin || 'N/A';
    if (document.getElementById('v_pat')) document.getElementById('v_pat').innerText = val.patMargin || 'N/A';

    const rawGmpVal = parseFloat((ipo.gmp || '').toString().replace(/₹/g, '').replace(/,/g, '').trim()) || 0;
    let issuePriceVal = getResolvedIssuePrice(ipo);

    if (document.getElementById('g_gmp')) {
        document.getElementById('g_gmp').innerHTML = formatUnlistedPriceHtml(ipo, { fontSize: '15px', pctFontSize: '12.5px' });
    }

    const estimatedListingPriceCalc = (issuePriceVal > 0 && rawGmpVal !== 0) ? Math.round((issuePriceVal + rawGmpVal) * 100) / 100 : 0;
    
    if (document.getElementById('g_estprice')) {
        document.getElementById('g_estprice').innerText = estimatedListingPriceCalc > 0 ? `₹${estimatedListingPriceCalc.toLocaleString('en-IN')}` : (ipo.estPrice || 'N/A');
    }
    
    const exactRetailProfit = rawGmpVal * retailTotalShares;
    if (document.getElementById('g_profit')) {
        document.getElementById('g_profit').innerText = rawGmpVal > 0 ? `₹${exactRetailProfit.toLocaleString('en-IN')}` : 'N/A';
    }

    if (document.getElementById('g_kostak')) document.getElementById('g_kostak').innerText = ipo.kostak || 'N/A';
    if (document.getElementById('g_ss')) document.getElementById('g_ss').innerText = ipo.ss || 'N/A';

    const hniProfitTotal = rawGmpVal * hniTotalShares;

    if (document.getElementById('g_hni_profit')) {
        document.getElementById('g_hni_profit').innerText = `₹${hniProfitTotal.toLocaleString('en-IN')}`;
    }
    
    const reservationTbody = document.getElementById('reservationTableBody');
    if (reservationTbody) {
        reservationTbody.innerHTML = '';
        
        let totalSharesCount = 0;
        if (ipo.totalSize) {
            let rawTotal = ipo.totalSize.replace(/[^0-9]/g, '');
        }
        
        let baseShares = parseFloat(ipo.lotRaw) * 100000 || 5152000;
        if (ipo.totalSize) {
            const sharesMatch = ipo.totalSize.match(/([\d,]+)\s*shares/i);
            if (sharesMatch) {
                let parsed = parseFloat(sharesMatch[1].replace(/,/g, ''));
                if (parsed > 0) baseShares = parsed;
            } else if (!isNaN(parseFloat(ipo.totalSize.replace(/,/g, '')))) {
                baseShares = parseFloat(ipo.totalSize.replace(/,/g, ''));
            }
        }

        let reservationData = (ipo.reservation && ipo.reservation.length > 0) ? [...ipo.reservation] : [
            { category: "QIB", percentage: "50%" },
            { category: "NII (HNI)", percentage: "15%" },
            { category: "Retail", percentage: "35%" }
        ];

        reservationData.forEach(row => {
            let pct = parseFloat(row.percentage) || 0;
            let calculatedShares = Math.round((baseShares * pct) / 100);
            let formattedShares = (pct > 0 && row.shares && row.shares !== '-' && row.shares !== '0')
                ? row.shares
                : (calculatedShares > 0 ? calculatedShares.toLocaleString('en-IN') : '0');

            reservationTbody.innerHTML += `
                <tr>
                    <td style="text-align:left;"><strong>${row.category}</strong></td>
                    <td style="text-align:center;">${row.percentage}</td>
                    <td style="text-align:center;">${formattedShares}</td>
                </tr>
            `;
        });
    }

    const subSharesTbody = document.getElementById('subSharesTableBody');
    if (subSharesTbody) {
        subSharesTbody.innerHTML = '';
        let totalOfferedShares = 0, totalAppliedShares = 0;
        const sharesData = ipo.subShares || [];

        sharesData.forEach(row => {
            if (row.cat !== "B-NII(₹10L+)" && row.cat !== "S-NII(₹2-10L)") {
                totalOfferedShares += (row.off || 0);
                totalAppliedShares += (row.app || 0);
            }
            
            let times = (row.off > 0 && row.app > 0) ? (row.app / row.off).toFixed(2) : '-';
            let offText = row.off > 0 ? row.off.toLocaleString('en-IN') : '-';
            let appText = row.app > 0 ? row.app.toLocaleString('en-IN') : '-';

            subSharesTbody.innerHTML += `
                <tr>
                    <td style="text-align:left;">${row.cat}</td>
                    <td style="text-align:center;">${offText}</td>
                    <td style="text-align:center;">${appText}</td>
                    <td style="text-align:center; font-weight: 600;">${times !== '-' ? times + 'x' : '-'}</td>
                </tr>
            `;
        });

        let totalShareTimes = totalOfferedShares > 0 ? (totalAppliedShares / totalOfferedShares).toFixed(2) + 'x' : '0.00x';
        subSharesTbody.innerHTML += `
            <tr style="background-color: #f8fafc; font-weight: 700;">
                <td style="text-align:left;">Total</td>
                <td style="text-align:center;">${totalOfferedShares.toLocaleString('en-IN')}</td>
                <td style="text-align:center;">${totalAppliedShares.toLocaleString('en-IN')}</td>
                <td style="text-align:center; color: #1d4ed8;">${totalShareTimes}</td>
            </tr>
        `;
    }

    const lotBody = document.getElementById('lotMatrixBody');
    if (lotBody) {
        lotBody.innerHTML = '';
        
        let lotsList = (ipo.customLots && ipo.customLots.length > 0) ? [...ipo.customLots] : [
            { app: "Retail Min", lot: 1 },
            { app: "Small HNI", lot: 14 },
            { app: "Big HNI", lot: 68 }
        ];

        lotsList.forEach(row => {
            const lotVal = parseInt(row.lot) || 1;
            const totalShares = lotVal * lotSizeNum;
            const totalAmt = totalShares * cutOffPrice;
            
            lotBody.innerHTML += `
                <tr>
                    <td style="text-align:left;"><strong>${row.app}</strong></td>
                    <td style="text-align:center;">${lotVal}</td>
                    <td style="text-align:center;">${totalShares.toLocaleString('en-IN')}</td>
                    <td style="text-align:center;">${totalAmt ? '₹' + totalAmt.toLocaleString('en-IN') : 'N/A'}</td>
                </tr>
            `;
        });
    }

    const subAppsTbody = document.getElementById('subAppsTableBody');
    if (subAppsTbody) {
        subAppsTbody.innerHTML = '';
        const appsData = ipo.subApps || [];
        const lotSizeNum = ipo.lotRaw || parseInt(ipo.lotSize) || 1;

        let retailTotalShares = lotSizeNum;
        let sHniTotalShares = lotSizeNum * 14;
        let bHniTotalShares = lotSizeNum * 68;

        if (ipo.customLots && ipo.customLots.length > 0) {
            ipo.customLots.forEach(cl => {
                const appName = cl.app ? cl.app.toLowerCase() : '';
                const lotVal = parseInt(cl.lot) || 1;
                const totalSh = lotVal * lotSizeNum;

                if (appName.includes('retail')) {
                    retailTotalShares = totalSh;
                } else if (appName.includes('small') || appName.includes('s-nii') || appName.includes('s-hni')) {
                    sHniTotalShares = totalSh;
                } else if (appName.includes('big') || appName.includes('b-nii') || appName.includes('b-hni')) {
                    bHniTotalShares = totalSh;
                }
            });
        }

        let calculatedApps = [];
        if (ipo.subShares && ipo.subShares.length > 0) {
            ipo.subShares.forEach(s => {
                if (s.cat === "B-NII(₹10L+)" || s.cat === "S-NII(₹2-10L)" || s.cat === "Retail") {
                    calculatedApps.push({ cat: s.cat, off: s.off || 0, app: s.app || 0 });
                }
            });
        } else if (appsData.length > 0) {
            calculatedApps = appsData;
        }

        if (calculatedApps.length === 0) {
            calculatedApps = [
                { cat: "B-NII(₹10L+)", off: 0, app: 0 },
                { cat: "S-NII(₹2-10L)", off: 0, app: 0 },
                { cat: "Retail", off: 0, app: 0 }
            ];
        }

        calculatedApps.forEach(row => {
            let reserveDivisor = retailTotalShares;
            let appliedDivisor = retailTotalShares;

            if (row.cat.includes("B-NII")) {
                reserveDivisor = sHniTotalShares;
                appliedDivisor = bHniTotalShares;
            } else if (row.cat.includes("S-NII")) {
                reserveDivisor = sHniTotalShares;
                appliedDivisor = sHniTotalShares;
            } else if (row.cat.includes("Retail")) {
                reserveDivisor = retailTotalShares;
                appliedDivisor = retailTotalShares;
            }

            let reserveApps = (row.off > 0 && reserveDivisor > 0) ? Math.round(row.off / reserveDivisor) : '-';
            let appliedApps = (row.app > 0 && appliedDivisor > 0) ? Math.round(row.app / appliedDivisor) : '-';
            
            let appTimes = (typeof reserveApps === 'number' && typeof appliedApps === 'number' && reserveApps > 0) ? (appliedApps / reserveApps).toFixed(2) : '-';

            let resText = typeof reserveApps === 'number' ? reserveApps.toLocaleString('en-IN') : '-';
            let appText = typeof appliedApps === 'number' ? appliedApps.toLocaleString('en-IN') : '-';

            subAppsTbody.innerHTML += `
                <tr>
                    <td style="text-align:left;">${row.cat}</td>
                    <td style="text-align:center;">${resText}</td>
                    <td style="text-align:center;">${appText}</td>
                    <td style="text-align:center; font-weight: 600;">${appTimes !== '-' ? appTimes + 'x' : '-'}</td>
                </tr>
            `;
        });
    }

    // Company Financials rendering (all years dynamically sorted + comparison chart)
    const finTbody = document.getElementById('financialsTableBody');
    if (finTbody && ipo.fin) {
        finTbody.innerHTML = '';
        const fList = extractOrderedFinancialRows(ipo.fin);

        fList.forEach(f => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td style="text-align:left;"><strong>${f.yr || 'FY'}</strong></td>
                <td style="text-align:center;">${f.ast || '-'}</td>
                <td style="text-align:center;">${f.rev || '-'}</td>
                <td style="text-align:center;">${f.exp || '-'}</td>
                <td style="text-align:center;">${f.prf || '-'}</td>
            `;
            finTbody.appendChild(tr);
        });
    }
    initFinancialComparisonChart(ipo);

    // ==========================================
    // IPO Registrar (Dynamic Sync from IPO Data + Saved Registrars)
    // ==========================================
    const savedRegistrars = JSON.parse(localStorage.getItem('live_ipo_registrars')) || [];
    const registrarFallbackCatalog = [
        { key: "BIGSHARE", name: "Bigshare Services Private Limited", website: "bigshareonline.com", email: "ipo@bigshareonline.com" },
        { key: "MUFG", name: "MUFG Intime India Private Limited", website: "in.mpms.mufg.com", email: "ipo.helpdesk@linkintime.co.in" },
        { key: "LINKINTIME", name: "Link-Intime India Private Ltd", website: "linkintime.co.in", email: "ipo.helpdesk@linkintime.co.in" },
        { key: "KFIN", name: "Kfin Technologies Private Limited", website: "kfintech.com", email: "einward.ris@kfintech.com" },
        { key: "MAASHITLA", name: "Maashitla Securities Private Limited", website: "maashitla.com", email: "investor.ipo@maashitla.com" },
        { key: "PURVA", name: "Purva Sharegistry (India) Private Limited", website: "purvashare.com", email: "newissue@purvashare.com" },
        { key: "CAMEO", name: "Cameo Corporate Services Limited", website: "cameoindia.com", email: "investor@cameoindia.com" },
        { key: "SKYLINE", name: "Skyline Financial Services Private Limited", website: "skylinerta.com", email: "info@skylinerta.com" },
        { key: "MAS", name: "Mas Services Limited", website: "masserv.com", email: "ipo@masserv.com" },
        { key: "SATELLITE", name: "Satellite Corporate Services Private Limited", website: "satellitecorporate.com", email: "service@satellitecorporate.com" },
        { key: "INTEGRATED", name: "Integrated Registry Management Services (P) Limited", website: "integratedregistry.in", email: "corpserv@integratedindia.in" },
        { key: "ABHIPRA", name: "Abhipra Capital Limited", website: "abhipra.com", email: "rta@abhipra.com" },
        { key: "ACCURATE", name: "Accurate Securities & Registry Private Limited", website: "accuratesecurities.com", email: "info@accuratesecurities.com" },
        { key: "BEETAL", name: "Beetal Financial & Computer Services (P) Limited", website: "beetal.in", email: "beetalrta@gmail.com" },
        { key: "ALANKIT", name: "Alankit Assignments Ltd", website: "alankit.com", email: "rta@alankit.com" },
        { key: "ANKIT", name: "Ankit Consultancy Pvt.Ltd", website: "ankitonline.com", email: "investor@ankitonline.com" },
        { key: "MUDRA", name: "Mudra RTA Ventures Private Limited", website: "mudrarta.com", email: "info@mudrarta.com" }
    ];
    let matchedReg = savedRegistrars.find(r => r.url === ipo.registrarUrl || r.name === ipo.regName);
    if (!matchedReg) {
        const regSearchStr = `${ipo.registrarId || ''} ${ipo.regName || ''} ${ipo.registrarUrl || ''} ${ipo.regWeb || ''}`.toUpperCase();
        if (regSearchStr.includes('MPMS.MUFG') || regSearchStr.includes('MUFG')) {
            matchedReg = savedRegistrars.find(r => (r.id || '').toUpperCase() === 'MUFG') || registrarFallbackCatalog.find(r => r.key === 'MUFG');
        } else if (regSearchStr.includes('LINKINTIME')) {
            matchedReg = savedRegistrars.find(r => ['LINKINTIME', 'MUFG'].includes((r.id || '').toUpperCase())) || registrarFallbackCatalog.find(r => r.key === 'MUFG');
        } else if (regSearchStr.includes('KFIN') || regSearchStr.includes('KOSMIC') || regSearchStr.includes('KPRISM')) {
            matchedReg = savedRegistrars.find(r => (r.id || '').toUpperCase() === 'KFIN') || registrarFallbackCatalog.find(r => r.key === 'KFIN');
        } else if (regSearchStr.includes('MASSERV') || /\bMAS\b/.test(regSearchStr)) {
            matchedReg = savedRegistrars.find(r => (r.id || '').toUpperCase() === 'MAS') || registrarFallbackCatalog.find(r => r.key === 'MAS');
        } else {
            const catHit = registrarFallbackCatalog.find(c => (c.key !== 'ANKIT' || !regSearchStr.includes('ALANKIT')) && (regSearchStr.includes(c.key) || regSearchStr.includes(c.website.toUpperCase())));
            if (catHit) {
                matchedReg = savedRegistrars.find(r => (r.id || '').toUpperCase() === catHit.key) || catHit;
            }
        }
    }

    const resolvedRegName = ipo.regName || (matchedReg && matchedReg.name) || 'N/A';
    const resolvedRegWeb = ipo.regWeb || (matchedReg && matchedReg.website) || '';
    const resolvedRegUrl = ipo.registrarUrl || (matchedReg && matchedReg.url) || (resolvedRegWeb ? `https://${resolvedRegWeb}` : '#');
    const resolvedRegMobile = ipo.regMobile || (matchedReg && matchedReg.mobile) || 'N/A';
    const resolvedRegEmail = ipo.regEmail || (matchedReg && matchedReg.email) || '';

    if (document.getElementById('reg_name')) document.getElementById('reg_name').innerText = resolvedRegName;

    const webEl = document.getElementById('reg_web');
    if (webEl) {
        webEl.innerText = resolvedRegWeb || (resolvedRegUrl !== '#' ? resolvedRegUrl : 'N/A');
        webEl.href = resolvedRegUrl || '#';
    }

    if (document.getElementById('reg_mobile')) document.getElementById('reg_mobile').innerText = resolvedRegMobile;

    const emailEl = document.getElementById('reg_email');
    if (emailEl) {
        emailEl.innerText = resolvedRegEmail || 'N/A';
        emailEl.href = resolvedRegEmail ? `mailto:${resolvedRegEmail}` : '#';
    }

    const allotUrlEl = document.getElementById('reg_allotment_url');
    if (allotUrlEl) {
        allotUrlEl.href = resolvedRegUrl || '#';
        allotUrlEl.innerHTML = matchedReg ? "🔍 Check Allotment" : "Click to Check Allotment ↗";
    }

    if (document.getElementById('reg_leads')) document.getElementById('reg_leads').innerText = ipo.leadManagers || "Kotak Mahindra Capital, Axis Capital";

    // Company Contact Details (auto-fetched from Chittorgarh "Contact Details" section)
    const ccName = String(ipo.companyContactName || '').trim();
    const ccAddress = String(ipo.companyContactAddress || '').trim();
    const ccPhone = String(ipo.companyContactPhone || '').trim();
    const ccEmail = String(ipo.companyContactEmail || '').trim();
    const ccWebRaw = String(ipo.companyContactWebsite || '').trim();
    const ccWebHref = ccWebRaw
        ? (/^https?:\/\//i.test(ccWebRaw) ? ccWebRaw : `https://${ccWebRaw}`)
        : '';
    const ccWebLabel = ccWebHref
        ? ccWebHref.replace(/^https?:\/\//i, '').replace(/\/+$/, '')
        : '';

    const setContactLinkField = (elId, text, href, isExternal = false) => {
        const el = document.getElementById(elId);
        if (!el) return;
        if (text && href) {
            el.innerText = text;
            el.setAttribute('href', href);
            if (isExternal) {
                el.setAttribute('target', '_blank');
                el.setAttribute('rel', 'noopener noreferrer');
            }
            el.classList.remove('contact-na');
            el.classList.add('contact-link');
            el.style.pointerEvents = 'auto';
        } else if (text) {
            el.innerText = text;
            el.removeAttribute('href');
            el.classList.remove('contact-link');
            el.classList.remove('contact-na');
            el.style.pointerEvents = 'none';
        } else {
            el.innerText = 'N/A';
            el.removeAttribute('href');
            el.classList.remove('contact-link');
            el.classList.add('contact-na');
            el.style.pointerEvents = 'none';
        }
    };

    if (document.getElementById('cc_name')) document.getElementById('cc_name').innerText = ccName || 'N/A';
    if (document.getElementById('cc_address')) document.getElementById('cc_address').innerText = ccAddress || 'N/A';
    const ccFirstPhoneDigits = ccPhone.split(/[\/,;]+/)[0].replace(/[^\d+]/g, '');
    setContactLinkField('cc_phone', ccPhone, ccFirstPhoneDigits.replace(/\D/g, '').length >= 6 ? `tel:${ccFirstPhoneDigits}` : '');
    setContactLinkField('cc_email', ccEmail, ccEmail && ccEmail.includes('@') ? `mailto:${ccEmail}` : '');
    setContactLinkField('cc_web', ccWebLabel, ccWebHref, true);

    if (document.getElementById('qs_priceband')) {
        document.getElementById('qs_priceband').innerText = ipo.priceBand ? `₹${ipo.priceBand}` : 'N/A';
        
        document.getElementById('qs_lotsize').innerHTML = `Retail: <strong>${retailTotalShares.toLocaleString('en-IN')} Shares</strong><br>HNI: <strong>${hniTotalShares.toLocaleString('en-IN')} Shares (${hniLotCount} Lots)</strong>`;

        let retailTotalInv = retailTotalShares * cutOffPrice;
        let hniTotalInv = hniTotalShares * cutOffPrice;

        document.getElementById('qs_investment').innerHTML = `Retail: <strong>₹${retailTotalInv.toLocaleString('en-IN')}</strong><br>HNI: <strong>₹${hniTotalInv.toLocaleString('en-IN')}</strong>`;

        let totalOff = 0, totalApp = 0;
        if (ipo.subShares) {
            ipo.subShares.forEach(row => {
                if (row.cat !== "B-NII(₹10L+)" && row.cat !== "S-NII(₹2-10L)") {
                    totalOff += (row.off || 0);
                    totalApp += (row.app || 0);
                }
            });
        }
        let overallSubTimes = totalOff > 0 ? (totalApp / totalOff).toFixed(2) + 'x' : '0.00x';
        document.getElementById('qs_subscribed').innerText = overallSubTimes;

        document.getElementById('qs_gmp').innerHTML = formatUnlistedPriceHtml(ipo);

        document.getElementById('qs_profit').innerHTML = `Retail: <strong style="color: #166534;">₹${exactRetailProfit.toLocaleString('en-IN')}</strong><br>HNI: <strong style="color: #166534;">₹${hniProfitTotal.toLocaleString('en-IN')}</strong>`;

        const currentStatusObj = getIpoStatus(ipo.openDate, ipo.closeDate, ipo.allotmentDate, ipo.listingDate, ipo.isAllotmentOut);
        document.getElementById('qs_status').innerHTML = `<span class="${currentStatusObj.class}" style="padding: 4px 10px; border-radius: 20px; font-size: 11.5px; display: inline-block;">${currentStatusObj.text}</span>`;
        
        const allotmentCell = document.getElementById('qs_allotment_btn');
        if (allotmentCell) {
            const today = new Date();
            today.setHours(0, 0, 0, 0);
            
            const allotDate = ipo.allotmentDate ? new Date(ipo.allotmentDate) : null;
            if (allotDate) allotDate.setHours(0, 0, 0, 0);

            if (ipo.isAllotmentOut === true || (allotDate && today >= allotDate)) {
                const regLink = ipo.registrarUrl || (ipo.regWeb ? `https://${ipo.regWeb}` : '#');
                allotmentCell.innerHTML = `
                    <a href="${regLink}" target="_blank" style="background-color: #16a34a; color: #ffffff; text-decoration: none; padding: 6px 12px; border-radius: 6px; font-size: 12px; font-weight: 600; display: inline-block; box-shadow: 0 2px 4px rgba(0,0,0,0.1);">
                        🔍 Check Allotment
                    </a>
                `;
            } else {
                allotmentCell.innerHTML = `<span style="color: #c2410c; background-color: #ffedd5; padding: 3px 8px; border-radius: 4px; font-size: 11.5px; font-weight: 700;">Waiting</span>`;
            }
        }
    }

    initLiveIpoPriceTracker(ipo, issuePriceVal);
    try {
        initPageViewsCounter(ipoId);
    } catch (_) {}
}

// ==========================================
// 6.0 COMPANY FINANCIALS COMPARISON CHART (4 Metrics + Margin Line)
// ==========================================
const FIN_CHART_METRICS = [
    { key: 'ast', label: 'Total Asset', color: '#5B82D8', group: 'balance' },
    { key: 'rev', label: 'Total Revenue', color: '#2CA58D', group: 'income' },
    { key: 'exp', label: 'Total Expenses', color: '#E09F3E', group: 'balance' },
    { key: 'prf', label: 'Profit', color: '#7C69EF', group: 'income' }
];

const finChartState = {
    rows: [],
    mode: 'columns',
    group: 'all',
    hiddenKeys: new Set(),
    selectedIdx: 0
};

function parseFinMetricNum(raw) {
    if (raw === null || raw === undefined) return null;
    const cleaned = String(raw).replace(/[₹,\s]|Cr\.?/gi, '').trim();
    if (!cleaned || cleaned === '-' || /^n\/?a$/i.test(cleaned) || /^nil$/i.test(cleaned)) return null;
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
}

function formatFinSvgNum(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '-';
    const abs = Math.abs(val);
    if (abs >= 1000) {
        return val.toLocaleString('en-IN', { maximumFractionDigits: 1 });
    }
    return Number.isInteger(val)
        ? String(val)
        : val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function formatFinReadoutNum(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    return val.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function extractOrderedFinancialRows(finObj) {
    if (!finObj || typeof finObj !== 'object') {
        return [
            { yr: 'FY-2024', ast: '-', rev: '-', exp: '-', prf: '-' },
            { yr: 'FY-2025', ast: '-', rev: '-', exp: '-', prf: '-' },
            { yr: 'FY-2026', ast: '-', rev: '-', exp: '-', prf: '-' },
            { yr: '30 Jun 2026', ast: '-', rev: '-', exp: '-', prf: '-' }
        ];
    }
    if (Array.isArray(finObj)) return finObj.filter(Boolean);

    const keyRank = (k) => {
        const fyMatch = String(k).match(/^fy(\d{2,4})$/i);
        if (fyMatch) {
            const yrNum = parseInt(fyMatch[1], 10);
            return (yrNum < 100 ? 2000 + yrNum : yrNum) * 100;
        }
        if (/latest/i.test(k)) return 999999;
        return 900000;
    };

    const sortedKeys = Object.keys(finObj).sort((a, b) => keyRank(a) - keyRank(b));
    const seenLabels = new Set();
    const out = [];
    for (const k of sortedKeys) {
        const row = finObj[k];
        if (!row || typeof row !== 'object') continue;
        const lbl = String(row.yr || k).trim();
        if (seenLabels.has(lbl)) continue;
        seenLabels.add(lbl);
        out.push({ ...row, yr: lbl });
    }
    return out;
}

function getActiveFinMetrics() {
    const base = FIN_CHART_METRICS.filter(m => {
        if (finChartState.group === 'income') return m.group === 'income';
        if (finChartState.group === 'balance') return m.group === 'balance';
        return true;
    });
    const visible = base.filter(m => !finChartState.hiddenKeys.has(m.key));
    return visible.length > 0 ? visible : base;
}

function isChartDarkTheme() {
    return typeof document !== 'undefined' && document.body.classList.contains('theme-dark');
}

function renderFinLegendRow(allRows) {
    const host = document.getElementById('finLegendRow');
    if (!host) return;
    const groupMetrics = FIN_CHART_METRICS.filter(m =>
        finChartState.group === 'all' || m.group === finChartState.group
    );

    host.innerHTML = groupMetrics.map(m => {
        const hasAnyData = allRows.some(r => r[m.key] !== null);
        const isMuted = finChartState.hiddenKeys.has(m.key);
        const naTag = hasAnyData ? '' : ' <span style="opacity:0.65;font-weight:500;">(—)</span>';
        return `
            <button type="button" class="fin-legend-item ${isMuted ? 'muted' : ''}" data-fin-key="${m.key}" title="Toggle ${m.label}">
                <span class="fin-legend-swatch" style="background:${m.color};"></span>
                <span>${m.label}${naTag}</span>
            </button>
        `;
    }).join('');

    host.querySelectorAll('.fin-legend-item').forEach(btn => {
        btn.addEventListener('click', () => {
            const k = btn.getAttribute('data-fin-key');
            if (!k) return;
            if (finChartState.hiddenKeys.has(k)) {
                finChartState.hiddenKeys.delete(k);
            } else {
                const groupKeys = groupMetrics.map(x => x.key);
                const remaining = groupKeys.filter(x => x !== k && !finChartState.hiddenKeys.has(x));
                if (remaining.length === 0) {
                    groupKeys.forEach(x => finChartState.hiddenKeys.delete(x));
                } else {
                    finChartState.hiddenKeys.add(k);
                }
            }
            renderFinancialComparisonViews();
        });
    });
}

function renderFinSelectedReadout() {
    const host = document.getElementById('finSelectedReadout');
    if (!host) return;
    const rows = finChartState.rows;
    if (!rows.length) {
        host.innerHTML = '';
        return;
    }
    const idx = Math.min(Math.max(0, finChartState.selectedIdx), rows.length - 1);
    const row = rows[idx];
    const groupMetrics = FIN_CHART_METRICS.filter(m =>
        finChartState.group === 'all' || m.group === finChartState.group
    );

    const metricsHtml = groupMetrics.map(m => `
        <span class="fin-readout-metric">
            <span class="fin-legend-swatch" style="background:${m.color};"></span>
            <span>${m.label}: <strong>${formatFinReadoutNum(row[m.key])}</strong></span>
        </span>
    `).join('');

    host.innerHTML = `<span class="fin-readout-period">${row.label}:</span> ${metricsHtml}`;
}

function renderFinMainChartSvg(layoutMeta) {
    const host = document.getElementById('finMainChartHost');
    if (!host) return;
    const { rows, svgW, padL, padR, groupW, drawnMetrics } = layoutMeta;

    const isDark = isChartDarkTheme();
    const labelColor = isDark ? '#cbd5e1' : '#334155';
    const xLabelColor = isDark ? '#e2e8f0' : '#475569';
    const gridColor = isDark ? '#2a2e42' : '#e2e8f0';
    const zeroColor = isDark ? '#475569' : '#cbd5e1';
    const hiBg = isDark ? 'rgba(99, 102, 241, 0.13)' : '#f4f7fb';

    const svgH = 236;
    const padT = 26;
    const padB = 42;
    const plotH = svgH - padT - padB;

    const allVals = [];
    rows.forEach(r => drawnMetrics.forEach(m => {
        if (r[m.key] !== null) allVals.push(r[m.key]);
    }));

    const maxVal = Math.max(0, ...(allVals.length ? allVals : [100]));
    const minVal = Math.min(0, ...(allVals.length ? allVals : [0]));
    const span = (maxVal - minVal) || 1;
    const yOf = (v) => padT + ((maxVal - v) / span) * plotH;
    const yZero = yOf(0);

    const gridLines = [0.25, 0.5, 0.75].map(frac => {
        const y = (padT + plotH * frac).toFixed(1);
        return `<line x1="${padL}" y1="${y}" x2="${svgW - padR}" y2="${y}" stroke="${gridColor}" stroke-width="1" stroke-dasharray="3 3" />`;
    }).join('');

    const highlights = rows.map((_, i) => {
        const gx = padL + i * groupW;
        const active = i === finChartState.selectedIdx;
        return `<rect x="${gx + 4}" y="4" width="${groupW - 8}" height="${svgH - 8}" rx="10" fill="${active ? hiBg : 'transparent'}" class="fin-year-slot" data-fin-idx="${i}" style="cursor:pointer;" />`;
    }).join('');

    let shapesHtml = '';

    if (finChartState.mode === 'lines') {
        drawnMetrics.forEach(m => {
            const pts = [];
            rows.forEach((r, i) => {
                const v = r[m.key];
                if (v === null) return;
                const cx = padL + i * groupW + groupW / 2;
                const cy = yOf(v);
                pts.push({ cx, cy, val: v, i });
            });
            if (pts.length >= 2) {
                const d = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(' ');
                shapesHtml += `<path d="${d}" fill="none" stroke="${m.color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />`;
            }
            pts.forEach(p => {
                shapesHtml += `
                    <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="4.5" fill="${m.color}" stroke="${isDark ? '#1c1e2b' : '#ffffff'}" stroke-width="1.5" />
                    <text x="${p.cx.toFixed(1)}" y="${(p.cy - 9).toFixed(1)}" text-anchor="middle" font-size="10.5" font-weight="700" fill="${labelColor}">${formatFinSvgNum(p.val)}</text>
                `;
            });
        });
    } else {
        const nBars = drawnMetrics.length;
        const barW = nBars >= 4 ? 22 : (nBars === 3 ? 28 : 34);
        const gap = nBars >= 4 ? 8 : 10;
        const clusterW = nBars * barW + (nBars - 1) * gap;

        rows.forEach((r, i) => {
            const gx = padL + i * groupW;
            const startX = gx + (groupW - clusterW) / 2;

            drawnMetrics.forEach((m, bIdx) => {
                const val = r[m.key];
                const bx = startX + bIdx * (barW + gap);
                if (val === null) return;

                const isNeg = val < 0;
                const yVal = yOf(val);
                const rawH = Math.abs(yZero - yVal);
                const barH = Math.max(3, rawH);
                const by = isNeg ? yZero : (yZero - barH);
                const barFill = isNeg ? '#EF4444' : m.color;
                const textY = isNeg ? (by + barH + 12) : (by - 6);

                shapesHtml += `
                    <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${barW}" height="${barH.toFixed(1)}" rx="3" fill="${barFill}" style="pointer-events:none;" />
                    <text x="${(bx + barW / 2).toFixed(1)}" y="${textY.toFixed(1)}" text-anchor="middle" font-size="10" font-weight="700" fill="${isNeg ? '#EF4444' : labelColor}" style="pointer-events:none;">${formatFinSvgNum(val)}</text>
                `;
            });
        });
    }

    const xLabels = rows.map((r, i) => {
        const cx = padL + i * groupW + groupW / 2;
        const active = i === finChartState.selectedIdx;
        return `<text x="${cx.toFixed(1)}" y="${svgH - 11}" text-anchor="middle" font-size="11.5" font-weight="${active ? '800' : '600'}" fill="${active ? (isDark ? '#FFFFFF' : '#0F172A') : xLabelColor}" style="pointer-events:none;">${r.label}</text>`;
    }).join('');

    host.innerHTML = `
        <svg class="fin-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" style="min-width:${svgW}px;">
            ${gridLines}
            ${highlights}
            <line x1="${padL}" y1="${yZero.toFixed(1)}" x2="${svgW - padR}" y2="${yZero.toFixed(1)}" stroke="${zeroColor}" stroke-width="1.2" />
            ${shapesHtml}
            ${xLabels}
        </svg>
    `;

    host.querySelectorAll('.fin-year-slot').forEach(el => {
        const pick = () => {
            const idx = parseInt(el.getAttribute('data-fin-idx'), 10);
            if (!Number.isNaN(idx) && idx !== finChartState.selectedIdx) {
                finChartState.selectedIdx = idx;
                renderFinancialComparisonViews();
            }
        };
        el.addEventListener('click', pick);
        el.addEventListener('mouseenter', pick);
    });
}

function renderFinMarginChartSvg(layoutMeta) {
    const section = document.getElementById('finMarginSection');
    const host = document.getElementById('finMarginChartHost');
    if (!section || !host) return;

    const { rows, svgW, padL, groupW } = layoutMeta;
    const pts = [];
    rows.forEach((r, i) => {
        if (r.rev !== null && r.rev > 0 && r.prf !== null) {
            const pct = (r.prf / r.rev) * 100;
            pts.push({ i, pct, cx: padL + i * groupW + groupW / 2, label: r.label });
        }
    });

    if (pts.length < 2) {
        section.style.display = 'none';
        return;
    }
    section.style.display = 'block';

    const isDark = isChartDarkTheme();
    const labelColor = isDark ? '#e2e8f0' : '#334155';
    const xLabelColor = isDark ? '#94a3b8' : '#64748b';
    const lineColor = '#5B82D8';

    const svgH = 92;
    const padT = 24;
    const padB = 24;
    const plotH = svgH - padT - padB;
    const vals = pts.map(p => p.pct);
    const minP = Math.min(...vals);
    const maxP = Math.max(...vals);
    const span = (maxP - minP) || 10;

    const coords = pts.map(p => ({
        ...p,
        cy: padT + ((maxP - p.pct) / span) * plotH
    }));

    const pathD = coords.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.cy.toFixed(1)}`).join(' ');
    const nodesHtml = coords.map(p => `
        <circle cx="${p.cx.toFixed(1)}" cy="${p.cy.toFixed(1)}" r="3.5" fill="${lineColor}" stroke="${isDark ? '#1c1e2b' : '#ffffff'}" stroke-width="1.5" />
        <text x="${p.cx.toFixed(1)}" y="${(p.cy - 8).toFixed(1)}" text-anchor="middle" font-size="11" font-weight="700" fill="${labelColor}">${p.pct.toFixed(1)}%</text>
    `).join('');

    const xTicks = rows.map((r, i) => {
        const cx = padL + i * groupW + groupW / 2;
        return `<text x="${cx.toFixed(1)}" y="${svgH - 6}" text-anchor="middle" font-size="10.5" font-weight="600" fill="${xLabelColor}">${r.label}</text>`;
    }).join('');

    host.innerHTML = `
        <svg class="fin-svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}" style="min-width:${svgW}px;">
            <path d="${pathD}" fill="none" stroke="${lineColor}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
            ${nodesHtml}
            ${xTicks}
        </svg>
    `;
}

function renderFinancialComparisonViews() {
    const rows = finChartState.rows;
    const host = document.getElementById('finMainChartHost');
    if (!host) return;

    if (!rows.length) {
        host.innerHTML = `<div style="padding:18px;text-align:center;color:#94a3b8;font-size:12.5px;">Financial data is not yet available for comparison chart.</div>`;
        const ro = document.getElementById('finSelectedReadout');
        if (ro) ro.style.display = 'none';
        const ms = document.getElementById('finMarginSection');
        if (ms) ms.style.display = 'none';
        return;
    }

    const activeMetrics = getActiveFinMetrics();
    const withData = activeMetrics.filter(m => rows.some(r => r[m.key] !== null));
    const drawnMetrics = withData.length > 0 ? withData : activeMetrics;

    const minGroupW = finChartState.mode === 'lines' ? 110 : Math.max(96, drawnMetrics.length * 30 + 22);
    const padL = 8;
    const padR = 8;
    const containerW = host.parentElement?.clientWidth || 540;
    const neededW = padL + padR + rows.length * minGroupW;
    const svgW = Math.max(containerW, neededW, 460);
    const groupW = (svgW - padL - padR) / rows.length;

    const layoutMeta = { rows, svgW, padL, padR, groupW, drawnMetrics };
    renderFinLegendRow(rows);
    renderFinMainChartSvg(layoutMeta);
    const ro = document.getElementById('finSelectedReadout');
    if (ro) ro.style.display = 'flex';
    renderFinSelectedReadout();
    renderFinMarginChartSvg(layoutMeta);
}

window.setFinChartMode = function (mode) {
    finChartState.mode = mode === 'lines' ? 'lines' : 'columns';
    document.getElementById('finBtnColumns')?.classList.toggle('active', finChartState.mode === 'columns');
    document.getElementById('finBtnLines')?.classList.toggle('active', finChartState.mode === 'lines');
    renderFinancialComparisonViews();
};

window.setFinChartGroup = function (group) {
    finChartState.group = ['all', 'income', 'balance'].includes(group) ? group : 'all';
    document.querySelectorAll('#finMetricFilterRow .fin-pill-btn').forEach(btn => {
        btn.classList.toggle('active', btn.getAttribute('data-fin-group') === finChartState.group);
    });
    renderFinancialComparisonViews();
};

function initFinancialComparisonChart(ipo) {
    const box = document.getElementById('section-financial-chart');
    if (!box) return;

    const rawRows = extractOrderedFinancialRows(ipo && ipo.fin);
    const parsedRows = rawRows.map(r => ({
        label: String(r.yr || 'FY').trim(),
        ast: parseFinMetricNum(r.ast),
        rev: parseFinMetricNum(r.rev),
        exp: parseFinMetricNum(r.exp),
        prf: parseFinMetricNum(r.prf)
    })).filter(r => r.ast !== null || r.rev !== null || r.exp !== null || r.prf !== null);

    finChartState.rows = parsedRows;
    finChartState.selectedIdx = 0;
    finChartState.hiddenKeys = new Set();

    renderFinancialComparisonViews();

    if (!window.__finChartListenersBound) {
        window.__finChartListenersBound = true;
        window.addEventListener('live_ipo_theme_changed', renderFinancialComparisonViews);
        window.addEventListener('resize', () => {
            if (finChartState.rows.length) renderFinancialComparisonViews();
        });
    }
}

// ==========================================
// 6.1 LIVE LISTING & CURRENT PRICE ENGINE (NSE & BSE)
// ==========================================
function formatStockPriceInr(val) {
    const num = parseFloat(val);
    if (isNaN(num) || num <= 0) return null;
    return num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function normalizeIpoCompanyName(str) {
    return (str || '')
        .toLowerCase()
        .replace(/\b(ipo|details|limited|ltd\.?|private|pvt\.?|india)\b/g, ' ')
        .replace(/[^a-z0-9]/g, '');
}

function cleanIpoNameQuery(str) {
    return (str || '')
        .replace(/\b(ipo|details|limited|ltd\.?|private|pvt\.?)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function buildExchangePriceLine(label, priceVal, pctVal, tooltip, useDayColorForPct) {
    const formatted = formatStockPriceInr(priceVal);
    if (!formatted) return '';
    let badgeHtml = '';
    if (pctVal !== null && pctVal !== undefined && !isNaN(pctVal)) {
        const sign = pctVal > 0 ? '+' : '';
        const color = pctVal > 0 ? '#16a34a' : (pctVal < 0 ? '#dc2626' : '#64748b');
        const decimals = useDayColorForPct ? 2 : 1;
        badgeHtml = ` <span style="font-size:11px; color:${color}; font-weight:600;">(${sign}${pctVal.toFixed(decimals)}%)</span>`;
    }
    const titleAttr = tooltip ? ` title="${tooltip.replace(/"/g, '&quot;')}"` : '';
    return `<span${titleAttr} style="display:inline-block;"><span style="color:#64748b; font-size:11px; font-weight:700;">${label}:</span> <strong style="color:#0f172a;">₹${formatted}</strong>${badgeHtml}</span>`;
}

function renderQuickListingPrices(listEl, nsePrice, bsePrice, issuePrice) {
    if (!listEl) return;
    const rows = [];
    const calcPct = (p) => (issuePrice > 0 && p > 0) ? (((p - issuePrice) / issuePrice) * 100) : null;
    if (nsePrice > 0) {
        const pct = calcPct(nsePrice);
        const tip = issuePrice > 0 ? `NSE Listing Open: ₹${formatStockPriceInr(nsePrice)} vs IPO Issue Price ₹${issuePrice}` : '';
        rows.push(buildExchangePriceLine('NSE', nsePrice, pct, tip, false));
    }
    if (bsePrice > 0) {
        const pct = calcPct(bsePrice);
        const tip = issuePrice > 0 ? `BSE Listing Open: ₹${formatStockPriceInr(bsePrice)} vs IPO Issue Price ₹${issuePrice}` : '';
        rows.push(buildExchangePriceLine('BSE', bsePrice, pct, tip, false));
    }
    listEl.innerHTML = rows.length > 0 ? rows.join('<br>') : `<span style="color:#94a3b8; font-weight:600;">-</span>`;
}

function renderQuickCurrentPrices(currEl, nseQuote, bseQuote, issuePrice, prevState) {
    if (!currEl) return;
    const rows = [];
    const buildLiveRow = (label, quote) => {
        if (!quote || !(quote.price > 0)) return '';
        const overallPct = issuePrice > 0 ? (((quote.price - issuePrice) / issuePrice) * 100) : null;
        const overallStr = overallPct !== null ? ` | Overall IPO Return: ${overallPct > 0 ? '+' : ''}${overallPct.toFixed(2)}%` : '';
        const chgStr = quote.chg !== null && !isNaN(quote.chg) ? ` | Day: ${quote.chg > 0 ? '+' : ''}${quote.chg.toFixed(2)} (${quote.pct > 0 ? '+' : ''}${quote.pct.toFixed(2)}%)` : '';
        const updStr = quote.lastupd ? ` | Updated: ${quote.lastupd}` : '';
        const tip = `${label} Live: ₹${formatStockPriceInr(quote.price)}${chgStr}${overallStr}${updStr}`;
        return buildExchangePriceLine(label, quote.price, quote.pct, tip, true);
    };

    const nseRow = buildLiveRow('NSE', nseQuote);
    const bseRow = buildLiveRow('BSE', bseQuote);
    if (nseRow) rows.push(nseRow);
    if (bseRow) rows.push(bseRow);

    if (rows.length === 0) {
        currEl.innerHTML = `<span style="color:#94a3b8; font-weight:600;">-</span>`;
        return;
    }
    currEl.innerHTML = rows.join('<br>');

    // Flash subtle tick highlight when either exchange price moves live
    const nextNse = nseQuote?.price || 0;
    const nextBse = bseQuote?.price || 0;
    if (prevState.initialized && (nextNse !== prevState.nse || nextBse !== prevState.bse)) {
        const wentUp = (nextNse > prevState.nse) || (nextBse > prevState.bse);
        currEl.style.transition = 'background-color 0.25s ease';
        currEl.style.backgroundColor = wentUp ? '#dcfce7' : '#fee2e2';
        setTimeout(() => { currEl.style.backgroundColor = ''; }, 650);
    }
    prevState.nse = nextNse;
    prevState.bse = nextBse;
    prevState.initialized = true;
}

async function queryMoneycontrolSuggestBrowser(q) {
    if (!q) return [];
    try {
        const r = await fetch(`https://www.moneycontrol.com/mccode/common/autosuggestion_solr.php?classic=true&query=${encodeURIComponent(q)}&type=1&format=json`, {
            cache: 'no-store'
        });
        if (!r.ok) return [];
        const data = await r.json();
        return Array.isArray(data) ? data.filter(x => x && x.sc_id && x.sc_id !== '0') : [];
    } catch {
        return [];
    }
}

async function resolveMoneycontrolIdInBrowser(ipo) {
    if (ipo.mcScId) return ipo.mcScId;
    if (ipo.isinCode) {
        const hits = await queryMoneycontrolSuggestBrowser(ipo.isinCode);
        if (hits.length > 0) {
            const match = hits.find(h => (h.pdt_dis_nm || '').toUpperCase().includes(ipo.isinCode.toUpperCase()));
            return (match || hits[0]).sc_id;
        }
    }
    if (ipo.nseCode) {
        const hits = await queryMoneycontrolSuggestBrowser(ipo.nseCode);
        const match = hits.find(h => (h.pdt_dis_nm || '').toUpperCase().includes(ipo.nseCode.toUpperCase()));
        if (match) return match.sc_id;
    }
    if (ipo.bseCode) {
        const hits = await queryMoneycontrolSuggestBrowser(ipo.bseCode);
        const match = hits.find(h => (h.pdt_dis_nm || '').includes(ipo.bseCode));
        if (match) return match.sc_id;
    }
    const cleanQ = cleanIpoNameQuery(ipo.name);
    const targetNorm = normalizeIpoCompanyName(ipo.name);
    if (cleanQ && targetNorm) {
        const hits = await queryMoneycontrolSuggestBrowser(cleanQ);
        const match = hits.find(h => normalizeIpoCompanyName(h.stock_name || h.name) === targetNorm);
        if (match) return match.sc_id;
    }
    return null;
}

function parseMoneycontrolPriceFeed(resJson, expectedIsin, expectedCode, codeField) {
    if (!resJson || String(resJson.code) !== '200' || !resJson.data) return null;
    const d = resJson.data;
    const price = parseFloat(d.pricecurrent);
    if (isNaN(price) || price <= 0) return null;
    if (expectedIsin && d.isinid && d.isinid.toUpperCase() !== expectedIsin.toUpperCase()) return null;
    if (expectedCode && d[codeField] && String(d[codeField]).toUpperCase() !== String(expectedCode).toUpperCase()) return null;
    return {
        price,
        chg: parseFloat(d.pricechange),
        pct: parseFloat(d.pricepercentchange),
        opn: parseFloat(d.OPN),
        prevdate: d.PREVDATE,
        clMaxDt: d.clMaxDt,
        lastupd: d.lastupd || '',
        code: d[codeField] ? String(d[codeField]).toUpperCase() : '',
        isin: d.isinid ? String(d.isinid).toUpperCase() : ''
    };
}

async function initLiveIpoPriceTracker(ipo, issuePrice) {
    if (window._ipoDetailLiveTimer) {
        clearInterval(window._ipoDetailLiveTimer);
        window._ipoDetailLiveTimer = null;
    }

    const listEl = document.getElementById('qs_listing_price');
    const currEl = document.getElementById('qs_current_price');
    if (!listEl && !currEl) return;

    const listAtUpper = (ipo.listingAt || 'BSE, NSE').toUpperCase();
    const allowNse = listAtUpper.includes('NSE') || !!ipo.nseCode || !!ipo.listingPriceNse;
    const allowBse = listAtUpper.includes('BSE') || !!ipo.bseCode || !!ipo.listingPriceBse;

    let nseListing = allowNse ? (parseFloat(ipo.listingPriceNse) || 0) : 0;
    let bseListing = allowBse ? (parseFloat(ipo.listingPriceBse) || 0) : 0;

    // Immediately render saved listing prices (zero wait)
    renderQuickListingPrices(listEl, nseListing, bseListing, issuePrice);

    const istTodayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const mightBeListed = !ipo.listingDate || ipo.listingDate <= istTodayStr || !!ipo.mcScId || nseListing > 0 || bseListing > 0;
    if (!mightBeListed) {
        renderQuickCurrentPrices(currEl, null, null, issuePrice, { initialized: false, nse: 0, bse: 0 });
        return;
    }

    const scId = await resolveMoneycontrolIdInBrowser(ipo);
    if (!scId) {
        renderQuickCurrentPrices(currEl, null, null, issuePrice, { initialized: false, nse: 0, bse: 0 });
        return;
    }

    const tickState = { initialized: false, nse: 0, bse: 0 };
    let isFetching = false;

    const refreshPrices = async () => {
        if (isFetching) return false;
        isFetching = true;
        try {
            const ts = Date.now();
            const [nseRaw, bseRaw] = await Promise.all([
                allowNse ? fetch(`https://priceapi.moneycontrol.com/pricefeed/nse/equitycash/${encodeURIComponent(scId)}?_=${ts}`, { cache: 'no-store' }).then(r => r.json()).catch(() => null) : Promise.resolve(null),
                allowBse ? fetch(`https://priceapi.moneycontrol.com/pricefeed/bse/equitycash/${encodeURIComponent(scId)}?_=${ts}`, { cache: 'no-store' }).then(r => r.json()).catch(() => null) : Promise.resolve(null)
            ]);

            const nseQ = parseMoneycontrolPriceFeed(nseRaw, ipo.isinCode, ipo.nseCode, 'NSEID');
            const bseQ = parseMoneycontrolPriceFeed(bseRaw, ipo.isinCode, ipo.bseCode, 'BSEID');

            // Fill Listing Details card (#section-listing) live if JSONBin didn't have codes yet
            const bseEl = document.getElementById('l_bse');
            const nseEl = document.getElementById('l_nse');
            const isinEl = document.getElementById('l_isin');
            if (bseEl && bseEl.innerText === 'N/A' && bseQ?.code) bseEl.innerText = bseQ.code;
            if (nseEl && nseEl.innerText === 'N/A' && nseQ?.code) nseEl.innerText = nseQ.code;
            const liveIsin = nseQ?.isin || bseQ?.isin;
            if (isinEl && isinEl.innerText === 'N/A' && liveIsin) isinEl.innerText = liveIsin;

            // Listing Day Fallback (if Chittorgarh Open row isn't saved yet)
            let listingChanged = false;
            if (nseQ && !(nseListing > 0) && nseQ.opn > 0) {
                const updDate = nseQ.lastupd.slice(0, 10);
                if (!nseQ.prevdate || (updDate && ipo.listingDate && updDate === ipo.listingDate) || (nseQ.clMaxDt && updDate && nseQ.clMaxDt === updDate)) {
                    nseListing = nseQ.opn;
                    listingChanged = true;
                }
            }
            if (bseQ && !(bseListing > 0) && bseQ.opn > 0) {
                const updDate = bseQ.lastupd.slice(0, 10);
                if (!bseQ.prevdate || (updDate && ipo.listingDate && updDate === ipo.listingDate) || (bseQ.clMaxDt && updDate && bseQ.clMaxDt === updDate)) {
                    bseListing = bseQ.opn;
                    listingChanged = true;
                }
            }
            if (listingChanged) {
                renderQuickListingPrices(listEl, nseListing, bseListing, issuePrice);
            }

            renderQuickCurrentPrices(currEl, nseQ, bseQ, issuePrice, tickState);
            return Boolean(nseQ || bseQ);
        } finally {
            isFetching = false;
        }
    };

    const hasLiveFeed = await refreshPrices();
    if (hasLiveFeed) {
        window._ipoDetailLiveTimer = setInterval(() => {
            if (!document.hidden) refreshPrices();
        }, 5000);
    }
}

// ==========================================
// 7. IMAGE SHARING UTILITIES (html2canvas & Base64 Proxy)
// ==========================================
window.__ipoLogoBase64Cache = window.__ipoLogoBase64Cache || {};

async function convertImageUrlToBase64(url) {
    if (!url || typeof url !== 'string') return null;
    if (url.startsWith('data:image/')) return url;
    if (window.__ipoLogoBase64Cache[url]) return window.__ipoLogoBase64Cache[url];

    const blobToDataUrl = (blob) => new Promise((resolve) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve(reader.result);
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(blob);
    });

    const fetchWithTimeout = async (targetUrl, opts = {}, ms = 4500) => {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
        try {
            return await fetch(targetUrl, ctrl ? { ...opts, signal: ctrl.signal } : opts);
        } finally {
            if (timer) clearTimeout(timer);
        }
    };

    // 1. Direct fetch with CORS mode
    try {
        const res = await fetchWithTimeout(url, { mode: 'cors' }, 3500);
        if (res.ok) {
            const blob = await res.blob();
            const b64 = await blobToDataUrl(blob);
            if (b64 && b64.startsWith('data:image/')) {
                window.__ipoLogoBase64Cache[url] = b64;
                return b64;
            }
        }
    } catch (_) {}

    // 2. High-speed weserv CORS proxy
    try {
        const proxyUrl = `https://images.weserv.nl/?url=${encodeURIComponent(url)}`;
        const res = await fetchWithTimeout(proxyUrl, {}, 4500);
        if (res.ok) {
            const blob = await res.blob();
            const b64 = await blobToDataUrl(blob);
            if (b64 && b64.startsWith('data:image/')) {
                window.__ipoLogoBase64Cache[url] = b64;
                return b64;
            }
        }
    } catch (_) {}

    // 3. Allorigins CORS proxy fallback
    try {
        const proxyUrl = `https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`;
        const res = await fetchWithTimeout(proxyUrl, {}, 4500);
        if (res.ok) {
            const blob = await res.blob();
            const b64 = await blobToDataUrl(blob);
            if (b64 && b64.startsWith('data:image/')) {
                window.__ipoLogoBase64Cache[url] = b64;
                return b64;
            }
        }
    } catch (_) {}

    return null;
}

const SHARE_SECTION_LABELS = {
    'section-hero': '📌 IPO Overview & Schedule',
    'section-quick-summary': '⚡ IPO Quick Summary',
    'section-combined-details': '📋 Important Dates & Details',
    'section-detailed-subscription': '📈 Subscription Details',
    'section-consolidated-financials': '💰 Company Financials (₹ in Cr)',
    'section-financial-chart': '📊 Financial comparison (₹ Crore)',
    'section-lotsizes-box': '📦 Lot Size Details',
    'section-listing': '🔔 Listing Details',
    'section-offer-docs': '📄 Offer Documents',
    'section-valuation': '📊 Company Valuation',
    'section-gmp': '📈 Live Unlisted Price',
    'section-reservation': '🎯 IPO Reservation Quota',
    'section-registrar': '🏢 IPO Registrar',
    'section-company-contact': '📞 Company Contact Details'
};

function getShareSectionBadgeLabel(sectionEl, sectionId, fileNamePrefix) {
    if (SHARE_SECTION_LABELS[sectionId]) return SHARE_SECTION_LABELS[sectionId];
    const headingText = sectionEl?.querySelector('.card-detail-header h3')?.textContent?.replace(/\s+/g, ' ').trim();
    if (headingText) return headingText;
    return String(fileNamePrefix || 'IPO Details').replace(/[-_]+/g, ' ').trim();
}

async function resolvePosterCompanyAndBrandLogos(ipoNameForFallback) {
    const pageLogoWrap = document.getElementById('d_logo_wrap');
    const pageLogoImg = pageLogoWrap ? pageLogoWrap.querySelector('img') : null;
    let companyLogoSrc = window.__currentIpoLogoBase64 || (pageLogoImg ? (pageLogoImg.getAttribute('src') || pageLogoImg.src || '') : '');
    if (companyLogoSrc && (companyLogoSrc.startsWith('http://') || companyLogoSrc.startsWith('https://'))) {
        const convertedCompany = await convertImageUrlToBase64(companyLogoSrc).catch(() => null);
        if (convertedCompany) {
            companyLogoSrc = convertedCompany;
            window.__currentIpoLogoBase64 = convertedCompany;
        } else if (typeof window !== 'undefined' && window.location && !companyLogoSrc.startsWith(window.location.origin)) {
            companyLogoSrc = '';
        }
    }
    const rawBrandUrl = new URL('liveipo-logo.jpg', window.location.href).href;
    let brandLogoSrc = await convertImageUrlToBase64(rawBrandUrl).catch(() => null);
    if (!brandLogoSrc) brandLogoSrc = rawBrandUrl;

    const companyFallbackText = ((pageLogoWrap && !pageLogoImg ? pageLogoWrap.innerText : '') || '')
        .trim() || String(ipoNameForFallback || 'IPO').replace(/\b(IPO|Details|Limited|Ltd\.?)\b/gi, ' ').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || 'IPO';

    return { companyLogoSrc, brandLogoSrc, companyFallbackText };
}

function isAppOrMobileShareMode() {
    if (typeof window === 'undefined') return false;
    if (window.__LIVEIPO_APP_MODE__ === true) return true;
    if (window.LiveIpoNativeShare && typeof window.LiveIpoNativeShare.shareImageBase64 === 'function') return true;
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) return true;
    try {
        if (new URLSearchParams(window.location.search).get('app') === '1') return true;
    } catch (_) {}
    return Boolean(document.body && document.body.classList.contains('is-mobile-ui'));
}

function showShareStatusToast(msg) {
    if (typeof window.showLiveIpoMobileToast === 'function') {
        window.showLiveIpoMobileToast(msg);
        return;
    }
    let el = document.getElementById('liveIpoMobileToast');
    if (!el) {
        el = document.createElement('div');
        el.id = 'liveIpoMobileToast';
        el.className = 'mobile-toast';
        document.body.appendChild(el);
    }
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.remove('show'), 2600);
}

function ensureHtml2CanvasAvailable() {
    if (typeof window.html2canvas === 'function') return Promise.resolve(true);
    if (window.__liveIpoHtml2CanvasPromise) return window.__liveIpoHtml2CanvasPromise;
    window.__liveIpoHtml2CanvasPromise = new Promise((resolve) => {
        const s = document.createElement('script');
        s.src = 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js';
        s.async = true;
        const timer = setTimeout(() => resolve(typeof window.html2canvas === 'function'), 10000);
        s.onload = () => { clearTimeout(timer); resolve(typeof window.html2canvas === 'function'); };
        s.onerror = () => { clearTimeout(timer); resolve(false); };
        (document.head || document.documentElement).appendChild(s);
    });
    return window.__liveIpoHtml2CanvasPromise;
}

function openLiveIpoSharePreviewModal({ dataUrl, blob, fileName, titleText, shareText }) {
    let modal = document.getElementById('liveIpoSharePreviewModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'liveIpoSharePreviewModal';
        modal.className = 'liveipo-share-modal-backdrop';
        modal.innerHTML = `
            <div class="liveipo-share-modal-card" role="dialog" aria-modal="true" aria-label="Share IPO Poster">
                <div class="liveipo-share-modal-head">
                    <span id="liveIpoShareModalTitle">Share IPO Poster</span>
                    <button type="button" class="liveipo-share-modal-close" id="liveIpoShareModalClose" aria-label="Close">✕</button>
                </div>
                <div class="liveipo-share-modal-body">
                    <div class="liveipo-share-modal-img-wrap">
                        <img id="liveIpoShareModalImg" alt="IPO HD Poster Preview" />
                    </div>
                    <pre class="liveipo-share-modal-caption" id="liveIpoShareModalCaption"></pre>
                </div>
                <div class="liveipo-share-modal-actions">
                    <button type="button" class="liveipo-share-act-btn primary" id="liveIpoShareModalNativeBtn">📤 Share</button>
                    <button type="button" class="liveipo-share-act-btn" id="liveIpoShareModalCopyBtn">📋 Copy</button>
                    <button type="button" class="liveipo-share-act-btn" id="liveIpoShareModalSaveBtn">⬇ Save</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);
        modal.addEventListener('click', (e) => {
            if (e.target === modal) modal.classList.remove('open');
        });
        document.getElementById('liveIpoShareModalClose').addEventListener('click', () => {
            modal.classList.remove('open');
        });
    }

    const titleEl = document.getElementById('liveIpoShareModalTitle');
    const imgEl = document.getElementById('liveIpoShareModalImg');
    const capEl = document.getElementById('liveIpoShareModalCaption');
    if (titleEl) titleEl.textContent = titleText ? `Share • ${titleText}` : 'Share IPO Poster';
    if (imgEl) imgEl.src = dataUrl;
    if (capEl) capEl.textContent = shareText || '';

    const nativeBtn = document.getElementById('liveIpoShareModalNativeBtn');
    const copyBtn = document.getElementById('liveIpoShareModalCopyBtn');
    const saveBtn = document.getElementById('liveIpoShareModalSaveBtn');

    nativeBtn.onclick = async () => {
        try {
            if (window.LiveIpoNativeShare && typeof window.LiveIpoNativeShare.shareImageBase64 === 'function') {
                const ok = window.LiveIpoNativeShare.shareImageBase64(dataUrl, fileName, titleText || 'Live IPO', shareText || '');
                if (ok) {
                    showShareStatusToast('✓ Opening share menu...');
                    modal.classList.remove('open');
                    return;
                }
            }
            const file = new File([blob], fileName, { type: 'image/png' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file], title: titleText, text: shareText });
                return;
            }
        } catch (err) {
            if (err && err.name === 'AbortError') return;
        }
        downloadImageBlob(blob, fileName);
        if (shareText && navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(shareText).catch(() => {});
        }
        showShareStatusToast('✓ HD Poster downloaded & text copied!');
    };

    copyBtn.onclick = async () => {
        try {
            if (navigator.clipboard && navigator.clipboard.writeText) {
                await navigator.clipboard.writeText(shareText || '');
                showShareStatusToast('✓ Caption copied!');
                return;
            }
        } catch (_) {}
        showShareStatusToast('Copy unavailable on this browser');
    };

    saveBtn.onclick = () => {
        downloadImageBlob(blob, fileName);
        showShareStatusToast('✓ Saving HD Poster PNG...');
    };

    modal.classList.add('open');
}

async function deliverCapturedPosterCanvas(canvas, fileName, titleText, shareText) {
    const appMode = isAppOrMobileShareMode();
    let dataUrl = '';
    try {
        dataUrl = canvas.toDataURL('image/png');
    } catch (e) {
        console.error('Canvas toDataURL failed:', e);
    }

    // 1. Native Android APK Share Sheet (attaches HD PNG image + caption text)
    if (dataUrl && window.LiveIpoNativeShare && typeof window.LiveIpoNativeShare.shareImageBase64 === 'function') {
        try {
            const ok = window.LiveIpoNativeShare.shareImageBase64(dataUrl, fileName, titleText || 'Live IPO', shareText || '');
            if (ok) {
                showShareStatusToast('✓ Opening share menu...');
                return true;
            }
        } catch (nativeErr) {
            console.error('Native share bridge error:', nativeErr);
        }
    }

    return new Promise((resolve) => {
        canvas.toBlob(async (blob) => {
            if (!blob) {
                if (appMode) showShareStatusToast('Unable to generate image. Please retry.');
                return resolve(false);
            }
            const file = new File([blob], fileName, { type: 'image/png' });

            // 2. Mobile App / Preview Mode: open HD Preview Modal immediately so user gets instant visual preview
            //    and a fresh tap gesture for Web Share (avoids WebView/browser gesture timeout & silent failures)
            if (appMode) {
                const finalDataUrl = dataUrl || await new Promise((r) => {
                    const fr = new FileReader();
                    fr.onloadend = () => r(fr.result || '');
                    fr.onerror = () => r('');
                    fr.readAsDataURL(blob);
                });
                openLiveIpoSharePreviewModal({ dataUrl: finalDataUrl, blob, fileName, titleText, shareText });
                return resolve(true);
            }

            // 3. Desktop Website behavior (unchanged)
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                try {
                    await navigator.share({
                        files: [file],
                        title: titleText,
                        text: shareText
                    });
                } catch (err) {
                    if (err.name !== 'AbortError') downloadImageBlob(blob, fileName);
                }
            } else {
                downloadImageBlob(blob, fileName);
            }
            resolve(true);
        }, 'image/png');
    });
}

window.LiveIpoSharePosterUtils = {
    convertImageUrlToBase64,
    deliverCapturedPosterCanvas,
    applyLightPosterOnClone,
    ensureHtml2CanvasAvailable,
    isAppOrMobileShareMode,
    showShareStatusToast
};

function applyLightPosterOnClone(clonedDoc) {
    if (clonedDoc && clonedDoc.body) {
        clonedDoc.body.classList.remove('theme-dark', 'is-mobile-ui');
        // Prevent html2canvas from refetching unrelated 403/CORS-blocked page images & iframes outside the poster stage
        clonedDoc.querySelectorAll('img, iframe').forEach(el => {
            if (!el.closest('.liveipo-share-export-stage')) {
                el.remove();
            }
        });
        clonedDoc.querySelectorAll('.liveipo-share-modal-backdrop, .mobile-bottom-nav-shell, .mobile-drawer, .mobile-market-sheet').forEach(el => {
            el.remove();
        });
    }
}

function parsePosterRgb(str) {
    const m = String(str || '').match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (!m) return null;
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: m[4] === undefined ? 1 : Number(m[4]) };
}

function getEffectivePosterBg(el, stopEl) {
    let cur = el;
    while (cur && cur.nodeType === 1) {
        const bg = parsePosterRgb(window.getComputedStyle(cur).backgroundColor);
        if (bg && bg.a > 0.15) return bg;
        if (cur === stopEl) break;
        cur = cur.parentElement;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
}

function normalizeShareCloneForLightPoster(rootEl) {
    if (!rootEl) return;

    rootEl.style.setProperty('background', '#ffffff', 'important');
    rootEl.style.setProperty('background-color', '#ffffff', 'important');
    rootEl.style.setProperty('color', '#0f172a', 'important');

    rootEl.querySelectorAll('.hero-card, .card-detail, .quick-summary-box, .fin-pill-btn:not(.active)').forEach(el => {
        el.style.setProperty('background', '#ffffff', 'important');
        el.style.setProperty('background-color', '#ffffff', 'important');
        el.style.setProperty('color', '#0f172a', 'important');
        el.style.setProperty('border-color', '#e2e8f0', 'important');
    });
    rootEl.querySelectorAll('.fin-mode-switch, .fin-selected-readout, .allotment-summary-bar').forEach(el => {
        el.style.setProperty('background', '#f8fafc', 'important');
        el.style.setProperty('background-color', '#f8fafc', 'important');
        el.style.setProperty('color', '#334155', 'important');
        el.style.setProperty('border-color', '#e2e8f0', 'important');
    });
    rootEl.querySelectorAll('table.structured-table th').forEach(th => {
        th.style.setProperty('background', '#f1f5f9', 'important');
        th.style.setProperty('background-color', '#f1f5f9', 'important');
        th.style.setProperty('color', '#1e293b', 'important');
        th.style.setProperty('border-color', '#cbd5e1', 'important');
    });
    rootEl.querySelectorAll('table.structured-table td').forEach(td => {
        td.style.setProperty('border-color', '#e2e8f0', 'important');
    });
    rootEl.querySelectorAll('table.table-data tr').forEach(tr => {
        tr.style.setProperty('border-bottom-color', '#f1f5f9', 'important');
    });
    rootEl.querySelectorAll('.sub-section-title').forEach(el => {
        el.style.setProperty('color', '#0369a1', 'important');
    });
    rootEl.querySelectorAll('.tag-badge').forEach(el => {
        el.style.setProperty('background', '#dcfce7', 'important');
        el.style.setProperty('color', '#166534', 'important');
        el.style.setProperty('border-color', '#86efac', 'important');
    });

    rootEl.querySelectorAll('svg').forEach(svg => {
        svg.querySelectorAll('text').forEach(txt => {
            const f = (txt.getAttribute('fill') || '').toLowerCase();
            if (f === '#ffffff' || f === '#fff') txt.setAttribute('fill', '#0F172A');
            else if (f === '#cbd5e1') txt.setAttribute('fill', '#334155');
            else if (f === '#e2e8f0' || f === '#f1f5f9' || f === '#f8fafc') txt.setAttribute('fill', '#475569');
        });
        svg.querySelectorAll('line').forEach(ln => {
            const s = (ln.getAttribute('stroke') || '').toLowerCase();
            if (s === '#2a2e42') ln.setAttribute('stroke', '#e2e8f0');
            else if (s === '#475569') ln.setAttribute('stroke', '#cbd5e1');
        });
        svg.querySelectorAll('circle').forEach(c => {
            const s = (c.getAttribute('stroke') || '').toLowerCase();
            if (s === '#1c1e2b') c.setAttribute('stroke', '#ffffff');
        });
        svg.querySelectorAll('rect').forEach(r => {
            const f = (r.getAttribute('fill') || '').toLowerCase();
            if (f.includes('99, 102, 241')) r.setAttribute('fill', '#f4f7fb');
        });
    });

    // Final guarantee sweep: if ANY element inside poster still has pale text on a white/light background, force dark ink inline!
    rootEl.querySelectorAll('*').forEach(el => {
        if (el.closest('svg')) return;
        const cs = window.getComputedStyle(el);
        const tc = parsePosterRgb(cs.color);
        if (!tc || tc.r < 175 || tc.g < 175 || tc.b < 175) return;
        const effBg = getEffectivePosterBg(el, rootEl);
        if (effBg.r > 185 && effBg.g > 185 && effBg.b > 185) {
            const tag = el.tagName;
            const isBold = tag === 'STRONG' || tag === 'TH' || /^H[1-4]$/.test(tag) || Number(cs.fontWeight) >= 700;
            el.style.setProperty('color', isBold ? '#0f172a' : '#334155', 'important');
        }
    });
}

async function shareSectionAsImage(sectionId, fileNamePrefix) {
    const sectionEl = document.getElementById(sectionId);
    if (!sectionEl) return;

    const shareBtn = sectionEl.querySelector('.btn-share:not(#btnShareAllotmentOut):not(#btnShareListingPoster)');
    const originalBtnText = shareBtn ? shareBtn.innerText : '';
    if (shareBtn) {
        shareBtn.innerText = '⏳ Generating HD...';
        shareBtn.disabled = true;
    }

    const ready = await ensureHtml2CanvasAvailable();
    if (!ready) {
        if (isAppOrMobileShareMode()) showShareStatusToast('Unable to load image generator. Check internet.');
        if (shareBtn) {
            shareBtn.innerText = originalBtnText;
            shareBtn.disabled = false;
        }
        return;
    }

    const escShare = s => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

    // Get IPO details from page
    const ipoName = (document.getElementById('d_name') ? document.getElementById('d_name').innerText.trim() : '') || 'IPO Details';
    const ipoType = (document.getElementById('d_type') ? document.getElementById('d_type').innerText.trim() : '') || 'Mainboard IPO';
    const ipoDates = (document.getElementById('d_dates') ? document.getElementById('d_dates').innerText.trim() : '');
    const ipoPrice = (document.getElementById('d_priceband') ? document.getElementById('d_priceband').innerText.trim() : '');
    const isSme = ipoType.toLowerCase().includes('sme');
    const sectionLabel = getShareSectionBadgeLabel(sectionEl, sectionId, fileNamePrefix);

    const metaParts = [];
    if (ipoPrice && ipoPrice !== '-') metaParts.push(`Price: ${ipoPrice}`);
    if (ipoDates && ipoDates !== '-') metaParts.push(`Dates: ${ipoDates}`);
    const metaLine = metaParts.join('  •  ');

    // Resolve current IPO's company logo and LiveIPO brand logo once cleanly
    const { companyLogoSrc, brandLogoSrc: brandLogoUrl, companyFallbackText } = await resolvePosterCompanyAndBrandLogos(ipoName);
    const headerLogoHtml = companyLogoSrc
        ? `<img src="${escShare(companyLogoSrc)}" alt="${escShare(ipoName)}" style="max-height: 40px; max-width: 96px; width: auto; height: auto; display: block; object-fit: contain;">`
        : `<span style="font-size: 13px; font-weight: 800; color: #0f172a; letter-spacing: 0.4px; white-space: nowrap;">${escShare(companyFallbackText)}</span>`;

    // Build an isolated off-screen widescreen poster so desktop & mobile both generate crisp, aligned HD posters without flickering UI
    const posterWidth = Math.min(Math.max(sectionEl.offsetWidth || 880, 880), 1140);
    const posterHost = document.createElement('div');
    posterHost.className = 'liveipo-share-export-stage';
    posterHost.style.cssText = `
        position: fixed;
        left: -99999px;
        top: 0;
        width: ${posterWidth}px;
        background: #ffffff;
        color: #0f172a;
        z-index: -1;
        pointer-events: none;
        font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
    `;

    const posterCard = document.createElement('div');
    posterCard.style.cssText = `
        width: ${posterWidth}px;
        background: #ffffff;
        border: 1.5px solid #cbd5e1;
        border-radius: 14px;
        overflow: hidden;
        box-sizing: border-box;
        -webkit-font-smoothing: antialiased;
        -moz-osx-font-smoothing: grayscale;
        text-rendering: geometricPrecision;
    `;

    // 1. Sleek Single-Row 3-Column Header: Left = Company IPO Logo | Center = IPO Name + Type + Price/Dates | Right = Section Pill
    const exportHeader = document.createElement('div');
    exportHeader.style.cssText = `
        background: linear-gradient(135deg, #09152b 0%, #172a4f 55%, #0f172a 100%);
        color: #ffffff;
        padding: 15px 22px;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
        border-bottom: 3px solid #38bdf8;
        box-sizing: border-box;
    `;
    exportHeader.innerHTML = `
        <div style="flex: 0 0 auto; min-width: 56px; max-width: 112px; height: 48px; background: #ffffff; padding: 4px 8px; border-radius: 10px; box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3); display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;">
            ${headerLogoHtml}
        </div>
        <div style="flex: 1 1 auto; text-align: center; min-width: 0; padding: 0 4px;">
            <div style="display: flex; align-items: center; justify-content: center; gap: 8px; flex-wrap: wrap;">
                <span style="font-size: 18px; font-weight: 800; color: #ffffff; letter-spacing: -0.25px; line-height: 1.25;">${escShare(ipoName)}</span>
                <span style="background: ${isSme ? 'linear-gradient(135deg, #9333ea 0%, #7e22ce 100%)' : 'linear-gradient(135deg, #0284c7 0%, #0ea5e9 100%)'}; color: #ffffff; padding: 3px 9px; border-radius: 5px; font-size: 11px; font-weight: 800; letter-spacing: 0.2px; box-shadow: 0 2px 6px rgba(0,0,0,0.2);">${escShare(ipoType)}</span>
            </div>
            ${metaLine ? `<div style="font-size: 12px; color: #cbd5e1; margin-top: 5px; font-weight: 600; letter-spacing: 0.1px;">${escShare(metaLine)}</div>` : ''}
        </div>
        <div style="flex: 0 0 auto; background: rgba(14, 165, 233, 0.2); border: 1.5px solid rgba(56, 189, 248, 0.65); color: #f0f9ff; padding: 6px 14px; border-radius: 22px; font-size: 12px; font-weight: 800; letter-spacing: 0.15px; white-space: nowrap; box-shadow: 0 2px 8px rgba(2, 132, 199, 0.25);">
            ${escShare(sectionLabel)}
        </div>
    `;

    // 2. Clone card content into clean infographic body
    const bodyClone = sectionEl.cloneNode(true);
    bodyClone.removeAttribute('id');
    bodyClone.className = sectionEl.className;
    bodyClone.style.cssText = `
        margin: 0 !important;
        padding: 16px 22px 14px 22px !important;
        border: none !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        background: #ffffff !important;
        width: 100% !important;
        box-sizing: border-box !important;
    `;

    // Remove interactive share buttons & redundant static footers inside clone
    bodyClone.querySelectorAll('.btn-share, .export-brand-footer').forEach(el => el.remove());

    // Section badge is already cleanly displayed in the top banner, so hide duplicate inner card-detail-header
    if (sectionId !== 'section-hero') {
        bodyClone.querySelectorAll('.card-detail-header').forEach(h => {
            h.style.display = 'none';
        });
    }

    // Ensure horizontal scroll wrappers expand cleanly in exported image without clipping columns
    bodyClone.querySelectorAll('[style*="overflow"]').forEach(el => {
        el.style.overflow = 'visible';
        el.style.overflowX = 'visible';
    });

    // Subtle infographic polish on table rows & headers inside cloned poster
    bodyClone.querySelectorAll('.sub-section-title').forEach((titleEl, idx) => {
        titleEl.style.fontSize = '13px';
        titleEl.style.fontWeight = '800';
        titleEl.style.color = '#0369a1';
        titleEl.style.letterSpacing = '0.15px';
        titleEl.style.marginTop = idx === 0 ? '2px' : '14px';
        titleEl.style.marginBottom = '6px';
        titleEl.style.paddingLeft = '8px';
        titleEl.style.borderLeft = '3.5px solid #0284c7';
    });

    bodyClone.querySelectorAll('table.table-data tbody tr, table.structured-table tbody tr').forEach((tr, idx) => {
        if (idx % 2 === 1 && !tr.style.background && !tr.style.backgroundColor) {
            tr.style.backgroundColor = '#f8fafc';
        }
    });

    // Preserve pre-cached company logo in hero card
    const clonedLogoWrap = bodyClone.querySelector('#d_logo_wrap');
    if (clonedLogoWrap) {
        const clonedImg = clonedLogoWrap.querySelector('img');
        if (clonedImg && window.__currentIpoLogoBase64) {
            clonedImg.src = window.__currentIpoLogoBase64;
            clonedImg.style.width = '100%';
            clonedImg.style.height = '100%';
            clonedImg.style.objectFit = 'contain';
            clonedImg.style.display = 'block';
        }
    }

    // 3. Branded Footer Bar (with LiveIPO Logo nicely aligned at bottom)
    const exportFooter = document.createElement('div');
    exportFooter.style.cssText = `
        background: linear-gradient(90deg, #f8fafc 0%, #f1f5f9 100%);
        border-top: 1.5px solid #e2e8f0;
        padding: 10px 22px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 14px;
        box-sizing: border-box;
    `;
    exportFooter.innerHTML = `
        <div style="display: flex; align-items: center; gap: 12px; text-align: left; min-width: 0;">
            <div style="flex: 0 0 auto; background: #ffffff; padding: 3px 7px; border-radius: 7px; border: 1px solid #cbd5e1; box-shadow: 0 2px 6px rgba(15, 23, 42, 0.08); display: inline-flex; align-items: center; justify-content: center;">
                <img src="${escShare(brandLogoUrl)}" alt="LiveIPO" style="height: 28px; width: auto; display: block; object-fit: contain;">
            </div>
            <div style="display: flex; align-items: center; flex-wrap: wrap; gap: 6px; min-width: 0;">
                <span style="font-size: 13px; font-weight: 800; color: #0f172a; white-space: nowrap;">Live IPO Portal</span>
                <span style="font-size: 11.5px; color: #475569; font-weight: 600;">• Live IPO Tracking, Unlisted Price, Subscription &amp; Allotment</span>
            </div>
        </div>
        <div style="flex: 0 0 auto; font-size: 11.5px; font-weight: 800; color: #ffffff; background: linear-gradient(135deg, #0284c7 0%, #0369a1 100%); padding: 6px 14px; border-radius: 20px; box-shadow: 0 2px 6px rgba(2, 132, 199, 0.25); white-space: nowrap;">
            🌐 www.liveipo.in
        </div>
    `;

    posterCard.appendChild(exportHeader);
    posterCard.appendChild(bodyClone);
    posterCard.appendChild(exportFooter);
    posterHost.appendChild(posterCard);
    document.body.appendChild(posterHost);
    normalizeShareCloneForLightPoster(bodyClone);

    try {
        // Convert all images (LiveIPO & Company logos) to Base64 inside cloned poster and wait for bitmap decode
        const allImgs = Array.from(posterCard.querySelectorAll('img'));
        await Promise.all(allImgs.map(async (img) => {
            if (img.src && (img.src.startsWith('http://') || img.src.startsWith('https://'))) {
                try {
                    const b64 = await convertImageUrlToBase64(img.src);
                    if (b64) {
                        img.src = b64;
                    } else if (window.location && !img.src.startsWith(window.location.origin)) {
                        img.style.display = 'none';
                        img.removeAttribute('src');
                    }
                } catch (_) {
                    if (window.location && !img.src.startsWith(window.location.origin)) {
                        img.style.display = 'none';
                        img.removeAttribute('src');
                    }
                }
            }
        }));

        await Promise.all(allImgs.map(async (img) => {
            if (!img.complete) {
                await new Promise(resolve => {
                    img.onload = resolve;
                    img.onerror = resolve;
                    setTimeout(resolve, 1500);
                });
            }
            if (typeof img.decode === 'function') {
                await img.decode().catch(() => {});
            }
        }));

        // Give browser layout engine one frame to settle width & table wrapping
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

        const canvas = await html2canvas(posterCard, {
            scale: 3,
            width: posterWidth,
            height: posterCard.scrollHeight,
            windowWidth: posterWidth + 80,
            backgroundColor: '#ffffff',
            useCORS: true,
            allowTaint: false,
            imageTimeout: 4000,
            logging: false,
            onclone: applyLightPosterOnClone
        });

        const safeName = ipoName.replace(/[^a-zA-Z0-9]/g, '_');
        const fileName = `${safeName}_${fileNamePrefix}.png`;
        const shareText = `📊 ${ipoName}\n${sectionLabel}\n👉 Track Live on Live IPO Portal: https://liveipo.in`;
        await deliverCapturedPosterCanvas(canvas, fileName, ipoName, shareText);
    } catch (error) {
        console.error('Error generating image:', error);
        if (isAppOrMobileShareMode()) showShareStatusToast('Failed to generate poster image. Please retry.');
    } finally {
        posterHost.remove();
        if (shareBtn) {
            shareBtn.innerText = originalBtnText;
            shareBtn.disabled = false;
            shareBtn.style.display = '';
        }
    }
}

async function captureCustomPosterHtml({ btnId, cardSelector, cardWidth, cardHtml, fileName, titleText, shareText }) {
    const btn = document.getElementById(btnId);
    const originalText = btn ? btn.innerText : '';
    if (btn) {
        btn.innerText = '⏳ Generating Poster...';
        btn.disabled = true;
    }

    const ready = await ensureHtml2CanvasAvailable();
    if (!ready) {
        if (isAppOrMobileShareMode()) showShareStatusToast('Unable to load image generator. Check internet.');
        if (btn) {
            btn.innerText = originalText;
            btn.disabled = false;
        }
        return;
    }

    const posterHost = document.createElement('div');
    posterHost.className = 'liveipo-share-export-stage';
    posterHost.style.cssText = `position:fixed; left:-99999px; top:0; width:${cardWidth + 20}px; padding:10px; background:#ffffff; color:#0f172a; z-index:-1; pointer-events:none;`;

    try {
        posterHost.innerHTML = cardHtml;
        document.body.appendChild(posterHost);

        const imgs = Array.from(posterHost.querySelectorAll('img'));
        await Promise.all(imgs.map(async (img) => {
            if (!img.complete) {
                await new Promise(resolve => {
                    img.onload = resolve;
                    img.onerror = resolve;
                    setTimeout(resolve, 1500);
                });
            }
            if (typeof img.decode === 'function') await img.decode().catch(() => {});
        }));
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));

        const cardEl = posterHost.querySelector(cardSelector) || posterHost;
        const canvas = await html2canvas(cardEl, {
            scale: 3,
            width: cardWidth,
            height: cardEl.scrollHeight,
            windowWidth: cardWidth + 60,
            backgroundColor: '#ffffff',
            useCORS: true,
            allowTaint: false,
            imageTimeout: 4000,
            logging: false,
            onclone: applyLightPosterOnClone
        });

        await deliverCapturedPosterCanvas(canvas, fileName, titleText, shareText);
    } catch (err) {
        console.error('Error generating custom poster:', err);
        if (isAppOrMobileShareMode()) showShareStatusToast('Failed to generate poster image. Please retry.');
    } finally {
        posterHost.remove();
        if (btn) {
            btn.innerText = originalText;
            btn.disabled = false;
        }
    }
}

async function shareAllotmentOutPoster() {
    const ipo = window.__currentIpoDetailObj;
    if (!ipo || !window.LiveIpoAllotmentPoster) return;

    const { companyLogoSrc, brandLogoSrc } = await resolvePosterCompanyAndBrandLogos(ipo.name);
    const cardHtml = window.LiveIpoAllotmentPoster.buildAllotmentPosterCardHtml(ipo, {
        companyLogoUri: companyLogoSrc,
        brandLogoUri: brandLogoSrc,
        checkerPath: 'liveipo.in/allotment-checker.html'
    });
    const safeName = String(ipo.name || 'IPO').replace(/[^a-zA-Z0-9]/g, '_');
    const checkerUrl = `https://liveipo.in/allotment-checker.html?ipoId=${encodeURIComponent(ipo.id || '')}`;
    await captureCustomPosterHtml({
        btnId: 'btnShareAllotmentOut',
        cardSelector: '#allotmentPosterCard',
        cardWidth: 960,
        cardHtml,
        fileName: `${safeName}_Allotment_Out.png`,
        titleText: `${ipo.name} Allotment Out`,
        shareText: `🎉 ${ipo.name} — Allotment Out Now!\n🔍 Check Allotment in 1 Click: ${checkerUrl}`
    });
}

async function shareListingDayPoster() {
    const ipo = window.__currentIpoDetailObj;
    if (!ipo || !window.LiveIpoListingPoster) return;

    const { companyLogoSrc, brandLogoSrc } = await resolvePosterCompanyAndBrandLogos(ipo.name);
    const cardHtml = window.LiveIpoListingPoster.buildListingPosterCardHtml(ipo, {
        companyLogoUri: companyLogoSrc,
        brandLogoUri: brandLogoSrc
    });
    const m = window.LiveIpoListingPoster.extractListingPosterMetrics(ipo);
    const safeName = String(ipo.name || 'IPO').replace(/[^a-zA-Z0-9]/g, '_');
    const detailUrl = `https://liveipo.in/ipo-detail.html?id=${encodeURIComponent(ipo.id || '')}`;
    const pctStr = `${m.isFlat ? '' : (m.isProfit ? '+' : '-')}${Math.abs(m.pct).toFixed(2)}%`;
    await captureCustomPosterHtml({
        btnId: 'btnShareListingPoster',
        cardSelector: '#listingPosterCard',
        cardWidth: 920,
        cardHtml,
        fileName: `${safeName}_Listing_Update.png`,
        titleText: `${ipo.name} Listing Update`,
        shareText: `🔔 ${ipo.name} Listed at ₹${Number(m.listPrice).toFixed(2)} (${pctStr}) vs Offer ₹${m.cutOff}!\n👉 Track Live Price: ${detailUrl}`
    });
}

function downloadImageBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

// ==========================================
// 8. AUTO INITIALIZATION (DOMContentLoaded)
// ==========================================
window.addEventListener('DOMContentLoaded', async () => {
    const savedVersion = localStorage.getItem(DATA_VERSION_KEY);
    if (savedVersion !== CURRENT_VERSION) {
        localStorage.setItem(DATA_VERSION_KEY, CURRENT_VERSION);
    }

    // Initialize Page Views Counter widget across all pages
    try {
        initPageViewsCounter();
    } catch (pvErr) {
        console.warn("Page views counter init warning:", pvErr);
    }

    if (document.getElementById('homeTableButton') || document.getElementById('homeTableBody')) {
        await loadHomeIpoTable();
    }
    if (document.getElementById('calendarTableBody')) {
        await loadCalendarTable('all');
    }
    if (document.getElementById('d_logo_wrap') || document.getElementById('section-hero')) {
        await loadDynamicIpoDetails();
    }
});

// ચિત્તોડગઢ પરથી સબસ્ક્રિપ્શન ડેટા ઓટોમેટિક ફેચ કરવા માટેનું ફંક્શન
async function fetchChittorgarhData(chittorgarhKey) {
    if (!chittorgarhKey) return null;
    try {
        let targetUrl = `https://www.chittorgarh.com/ipo_subscription${chittorgarhKey}`;
        let proxyUrl = `https://api.allorigins.win/get?url=${encodeURIComponent(targetUrl)}`;

        let response = await fetch(proxyUrl);
        if (!response.ok) return null;

        let data = await response.json();
        let htmlText = data.contents;

        let parser = new DOMParser();
        let doc = parser.parseFromString(htmlText, 'text/html');

        let tables = doc.querySelectorAll('table');
        if (tables.length < 2) return null;

        let subTable = tables[1];
        let rows = subTable.querySelectorAll('tbody tr');
        
        let scrapedData = {};

        rows.forEach(row => {
            let cols = row.querySelectorAll('td');
            if (cols.length >= 4) {
                let category = cols[0].textContent.trim().replace(/[\s*]/g, "").toLowerCase();
                let offered = cols[1].textContent.trim().replace(/,/g, '');
                let applied = cols[2].textContent.trim().replace(/,/g, '');
                let times = cols[3].textContent.trim().replace(/,/g, '');

                if (category.includes('qib')) {
                    scrapedData['QIB'] = { off: parseFloat(offered) || 0, app: parseFloat(applied) || 0, times: parseFloat(times) || 0 };
                } else if (category.includes('non') || category.includes('nii')) {
                    scrapedData['NII'] = { off: parseFloat(offered) || 0, app: parseFloat(applied) || 0, times: parseFloat(times) || 0 };
                } else if (category.includes('retail')) {
                    scrapedData['Retail'] = { off: parseFloat(offered) || 0, app: parseFloat(applied) || 0, times: parseFloat(times) || 0 };
                }
            }
        });

        return scrapedData;
    } catch (error) {
        console.error("Chittorgarh fetch error:", error);
        return null;
    }
}

// ==========================================
// 8.1 GLOBAL SYNCHRONIZED PAGE VIEWS COUNTER
// Real global traffic counter across all users & devices worldwide.
// Automatically resets "today" at 12:00 AM IST midnight, while "total" continues forever.
// ==========================================
const PAGE_VIEWS_STORAGE_KEY = 'live_ipo_page_views_v3';
const COUNT_API_BASE = 'https://countapi.mileshilliard.com/api/v1';
const pageViewHitKeysInSession = new Set();

// Clean up legacy local-only storage keys
try {
    localStorage.removeItem('live_ipo_page_views_v1');
    localStorage.removeItem('live_ipo_page_views_v2');
} catch (_) {}

function resolvePageViewKey(explicitKey = null) {
    if (explicitKey) return `ipo_${String(explicitKey).trim().toUpperCase()}`;

    const pathname = window.location.pathname.toLowerCase();
    const filename = pathname.substring(pathname.lastIndexOf('/') + 1) || 'index.html';

    if (filename === 'ipo-detail.html' || pathname.includes('ipo-detail')) {
        const urlParams = new URLSearchParams(window.location.search);
        const id = urlParams.get('id');
        if (id) {
            return `ipo_${id.trim().toUpperCase()}`;
        }
        return 'page_ipo_detail';
    }

    if (filename === '' || filename === 'index.html') return 'page_home';
    if (filename.includes('calendar')) return 'page_calendar';
    if (filename.includes('allotment')) return 'page_allotment';
    if (filename.includes('fii-dii')) return 'page_fiidii';
    if (filename.includes('indices-history')) return 'page_indices_history';
    if (filename.includes('indices')) return 'page_indices';
    if (filename.includes('index-stocks')) return 'page_index_stocks';
    if (filename.includes('demat')) return 'page_demat';

    const clean = filename.replace(/\.html$/i, '').replace(/[^a-z0-9_-]/g, '_');
    return `page_${clean || 'default'}`;
}

// Fetch helper with AbortController timeout & graceful error handling
async function fetchGlobalCount(action, key) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
        const resp = await fetch(`${COUNT_API_BASE}/${action}/${encodeURIComponent(key)}`, {
            signal: controller.signal
        });
        clearTimeout(timeout);
        if (!resp.ok) return 0;
        const ct = resp.headers.get("content-type") || "";
        if (!ct.includes("application/json")) return null;
        const data = await resp.json();
        const val = parseInt(data && data.value, 10);
        return isNaN(val) ? 0 : val;
    } catch (_) {
        clearTimeout(timeout);
        return null;
    }
}

// Read/write local cached stats to avoid any UI flash
function getCachedPageViewStats(pageKey) {
    const istDateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    try {
        const raw = localStorage.getItem(PAGE_VIEWS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && parsed.date === istDateStr && parsed.pages && parsed.pages[pageKey]) {
                return parsed.pages[pageKey];
            }
        }
    } catch (_) {}
    return null;
}

function saveCachedPageViewStats(pageKey, todayVal, totalVal) {
    const istDateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    try {
        let cache = { date: istDateStr, pages: {} };
        const raw = localStorage.getItem(PAGE_VIEWS_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && typeof parsed === 'object') {
                if (parsed.date === istDateStr && parsed.pages) {
                    cache = parsed;
                } else if (parsed.pages) {
                    // Previous day: reset today to 0 for all cached pages
                    cache.date = istDateStr;
                    for (const k in parsed.pages) {
                        cache.pages[k] = { today: 0, total: parsed.pages[k].total || 0 };
                    }
                }
            }
        }
        cache.pages[pageKey] = {
            today: Math.max(1, todayVal),
            total: Math.max(1, totalVal)
        };
        localStorage.setItem(PAGE_VIEWS_STORAGE_KEY, JSON.stringify(cache));
    } catch (_) {}
}

function updatePageViewDom(todayNum, totalNum) {
    const todayEl = document.getElementById('pv_today_count');
    const totalEl = document.getElementById('pv_total_count');
    const todayStr = Math.max(1, todayNum).toLocaleString('en-IN');
    const totalStr = Math.max(1, totalNum).toLocaleString('en-IN');
    if (todayEl) todayEl.innerText = todayStr;
    if (totalEl) totalEl.innerText = totalStr;
}

async function syncGlobalPageViews(pageKey, allowIncrement = true) {
    const istDateStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const dateNum = istDateStr.replace(/-/g, '');
    const cleanKey = pageKey.replace(/[^a-zA-Z0-9_-]/g, '_').toLowerCase();

    const todayApiKey = `liveipo_d_${dateNum}_${cleanKey}`;
    const totalApiKey = `liveipo_t_${cleanKey}`;

    // Session debounce: ensure we hit only once per page view lifecycle (within 10 seconds)
    const sessionHitKey = `pv_hit_${cleanKey}_${dateNum}`;
    const now = Date.now();
    let action = 'hit';

    if (!allowIncrement || pageViewHitKeysInSession.has(pageKey)) {
        action = 'get';
    } else {
        try {
            const lastHit = sessionStorage.getItem(sessionHitKey);
            if (lastHit && (now - parseInt(lastHit, 10)) < 10000) {
                action = 'get';
            }
        } catch (_) {}
    }

    if (action === 'hit') {
        pageViewHitKeysInSession.add(pageKey);
        try {
            sessionStorage.setItem(sessionHitKey, String(now));
        } catch (_) {}
    }

    // Concurrent global fetch for today and total
    const [todayRes, totalRes] = await Promise.all([
        fetchGlobalCount(action, todayApiKey),
        fetchGlobalCount(action, totalApiKey)
    ]);

    if (todayRes !== null && totalRes !== null) {
        let finalToday = Math.max(1, todayRes);
        let finalTotal = Math.max(1, totalRes);
        if (finalToday > finalTotal) finalTotal = finalToday;

        saveCachedPageViewStats(pageKey, finalToday, finalTotal);
        updatePageViewDom(finalToday, finalTotal);
        return { today: finalToday, total: finalTotal };
    }

    // Fallback if offline or network blocked
    const cached = getCachedPageViewStats(pageKey) || { today: 1, total: 1 };
    updatePageViewDom(cached.today, cached.total);
    return cached;
}

function initPageViewsCounter(explicitIpoId = null, allowIncrement = true) {
    const pageKey = resolvePageViewKey(explicitIpoId);

    // 1. Initial immediate render to prevent layout shift
    const cached = getCachedPageViewStats(pageKey) || { today: 1, total: 1 };
    const todayFormatted = Math.max(1, cached.today).toLocaleString('en-IN');
    const totalFormatted = Math.max(1, cached.total).toLocaleString('en-IN');

    let container = document.getElementById('pageViewsContainer');
    if (!container) {
        container = document.createElement('div');
        container.className = 'page-views-wrapper';
        container.id = 'pageViewsContainer';

        const mainEl = document.querySelector('main.main-content') || document.querySelector('main') || document.body;
        const lastP = mainEl ? mainEl.querySelector('p:last-of-type') : null;
        if (lastP && lastP.textContent && (lastP.textContent.includes('Privacy Policy') || lastP.textContent.includes('By proceeding') || lastP.textContent.includes('Disclaimer'))) {
            mainEl.insertBefore(container, lastP);
        } else if (mainEl) {
            mainEl.appendChild(container);
        } else {
            document.body.appendChild(container);
        }
    }

    container.innerHTML = `
        <div class="page-views-pill" title="Live Global Traffic: Today's visitors and all-time total across all users">
            <span class="page-views-icon" aria-hidden="true">
                <svg viewBox="0 0 24 24">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" stroke="#059669" stroke-width="2.1" fill="none" stroke-linecap="round" stroke-linejoin="round"/>
                    <circle cx="12" cy="12" r="3.4" fill="#059669"/>
                </svg>
            </span>
            <span class="page-views-item">
                <span class="page-views-count" id="pv_today_count">${todayFormatted}</span>
                <span class="page-views-label">today</span>
            </span>
            <span class="page-views-divider" aria-hidden="true"></span>
            <span class="page-views-item">
                <span class="page-views-count" id="pv_total_count">${totalFormatted}</span>
                <span class="page-views-label">total</span>
            </span>
        </div>
    `;

    // 2. Fetch live global stats from API asynchronously
    syncGlobalPageViews(pageKey, allowIncrement);
}

// Auto-refresh display if user stays on page past midnight 12:00 AM IST
let lastTrackedIstDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
setInterval(() => {
    try {
        const currentDate = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        if (currentDate !== lastTrackedIstDate) {
            lastTrackedIstDate = currentDate;
            initPageViewsCounter(null, false);
        }
    } catch (_) {}
}, 30000);

window.initPageViewsCounter = initPageViewsCounter;
window.syncGlobalPageViews = syncGlobalPageViews;

// ==========================================
// USER AUTHENTICATION (GOOGLE + FREE APPLE/ICLOUD & EMAIL)
// ==========================================
const GOOGLE_CLIENT_ID = "207372613533-2lvj2glt01tn79f5tnd38kcc6d74h2ch.apps.googleusercontent.com";
const USER_CLOUD_WORKER_URL = "https://liveipo-sync.mehul2687.workers.dev";
const USER_SESSION_TOKEN_KEY = "live_ipo_user_session";

let activeAuthModalMode = 'login';

function parseJwt(token) {
    try {
        const base64Url = token.split('.')[1];
        const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
        const jsonPayload = decodeURIComponent(atob(base64).split('').map(c => {
            return '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2);
        }).join(''));
        return JSON.parse(jsonPayload);
    } catch (e) {
        console.error("Error parsing JWT:", e);
        return null;
    }
}

function buildInitialsAvatar(name, provider) {
    const cleanName = String(name || 'User').trim();
    const initial = ((cleanName[0] || 'U').toUpperCase()).replace(/[^A-Z0-9]/g, '') || 'U';
    const bg = provider === 'apple_email' ? '#0f172a' : '#2563eb';
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="${bg}"/><text x="50%" y="54%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="Inter,Arial,sans-serif" font-size="28" font-weight="700">${initial}</text></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

async function sha256Hex(text) {
    if (window.crypto && window.crypto.subtle && window.TextEncoder) {
        const buf = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
        return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    // Lightweight fallback only for insecure LAN HTTP preview environments
    let h1 = 0x811c9dc5, h2 = 0x9e3779b9;
    for (let i = 0; i < text.length; i++) {
        const ch = text.charCodeAt(i);
        h1 = Math.imul(h1 ^ ch, 0x01000193);
        h2 = Math.imul(h2 ^ ch, 0x85ebca6b);
    }
    return (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');
}

function generateSaltHex() {
    if (window.crypto && window.crypto.getRandomValues) {
        const arr = new Uint8Array(12);
        window.crypto.getRandomValues(arr);
        return Array.from(arr).map(b => b.toString(16).padStart(2, '0')).join('');
    }
    return Date.now().toString(16) + Math.random().toString(16).slice(2, 10);
}

function isAppleEmailDomain(email) {
    return /@(icloud|me|mac)\.com$|@privaterelay\.appleid\.com$/i.test(String(email || '').trim());
}

function getSessionUser() {
    try {
        return JSON.parse(localStorage.getItem('live_ipo_user') || 'null');
    } catch (_) {
        return null;
    }
}

function getUserStorageKey(userOrKey) {
    const raw = typeof userOrKey === 'string'
        ? userOrKey
        : ((userOrKey && (userOrKey.email || userOrKey.id)) || '');
    const clean = String(raw).trim().toLowerCase();
    return clean ? `live_ipo_demat_accounts_${encodeURIComponent(clean)}` : null;
}

function getUserPendingKey(userOrKey) {
    const raw = typeof userOrKey === 'string'
        ? userOrKey
        : ((userOrKey && (userOrKey.email || userOrKey.id)) || '');
    const clean = String(raw).trim().toLowerCase();
    return clean ? `live_ipo_demat_pending_${encodeURIComponent(clean)}` : null;
}

function getUserSessionToken() {
    try {
        return (localStorage.getItem(USER_SESSION_TOKEN_KEY) || '').trim();
    } catch (_) {
        return '';
    }
}

function setUserSessionToken(token) {
    try {
        if (token) localStorage.setItem(USER_SESSION_TOKEN_KEY, String(token).trim());
        else localStorage.removeItem(USER_SESSION_TOKEN_KEY);
    } catch (_) {}
}

function saveUserSession(user, sessionToken) {
    localStorage.setItem('live_ipo_user', JSON.stringify(user));
    if (sessionToken !== undefined) {
        setUserSessionToken(sessionToken);
    }
    renderUserAuthState();
    closeAuthModal();
    window.dispatchEvent(new CustomEvent('live_ipo_auth_changed', {
        detail: { user, sessionReady: Boolean(getUserSessionToken()) }
    }));
    if (typeof checkAndEnforceTermsGate === 'function') {
        checkAndEnforceTermsGate({ forceCheckServer: true });
    }
}

async function exchangeGoogleTokenForSession(idToken) {
    const res = await fetch(`${USER_CLOUD_WORKER_URL}/user-auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ credential: idToken })
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok || !json.ok || !json.sessionToken) {
        throw new Error(json.error || `Google verification HTTP ${res.status}`);
    }
    return json;
}

async function fetchDematAccountsFromCloud(userKeyOverride) {
    const user = getSessionUser();
    const uKey = String(userKeyOverride || (user && (user.email || user.id)) || '').trim().toLowerCase();
    if (!uKey) return { ok: false, reason: 'no_user', status: 401, error: 'Please sign in first.' };

    const token = getUserSessionToken();
    if (!token) {
        return {
            ok: false,
            reason: 'no_token',
            status: 401,
            error: 'Please sign in again once to enable permanent cloud sync.'
        };
    }

    try {
        const res = await fetch(`${USER_CLOUD_WORKER_URL}/user-demat?t=${Date.now()}`, {
            cache: 'no-store',
            headers: {
                'Authorization': `Bearer ${token}`
            }
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
            if (res.status === 401 || json.code === 'auth_expired') {
                return { ok: false, reason: 'auth_expired', status: res.status, error: json.error || 'Session expired. Please sign in again.' };
            }
            if (res.status === 503 || json.code === 'kv_not_bound') {
                return { ok: false, reason: 'kv_not_bound', status: res.status, error: json.error || 'Cloud database binding pending.' };
            }
            return { ok: false, reason: 'server_error', status: res.status, error: json.error || `Cloud read HTTP ${res.status}` };
        }
        const accounts = Array.isArray(json.accounts) ? json.accounts : [];
        return {
            ok: true,
            exists: Boolean(json.exists),
            accounts,
            updatedAt: json.updatedAt || null
        };
    } catch (err) {
        return { ok: false, reason: 'network', status: 0, error: err && err.message ? err.message : 'Network error' };
    }
}

async function saveDematAccountsToCloud(userKeyOverride, accounts, { allowEmpty = false } = {}) {
    const user = getSessionUser();
    const uKey = String(userKeyOverride || (user && (user.email || user.id)) || '').trim().toLowerCase();
    if (!uKey) return { ok: false, reason: 'no_user', status: 401, error: 'Please sign in first.' };

    const localKey = getUserStorageKey(uKey);
    const pendingKey = getUserPendingKey(uKey);
    if (localKey) {
        try { localStorage.setItem(localKey, JSON.stringify(accounts)); } catch (_) {}
    }
    if (pendingKey) {
        try { localStorage.setItem(pendingKey, '1'); } catch (_) {}
    }

    const token = getUserSessionToken();
    if (!token) {
        return {
            ok: false,
            reason: 'no_token',
            status: 401,
            error: 'Saved only on this device. Sign in again once to save permanently to your cloud account.'
        };
    }

    try {
        const res = await fetch(`${USER_CLOUD_WORKER_URL}/user-demat/save`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${token}`
            },
            body: JSON.stringify({ accounts, allowEmpty: Boolean(allowEmpty) })
        });
        const json = await res.json().catch(() => ({}));
        if (!res.ok || !json.ok) {
            if (res.status === 401 || json.code === 'auth_expired') {
                return { ok: false, reason: 'auth_expired', status: res.status, error: json.error || 'Session expired. Please sign in again.' };
            }
            if (res.status === 503 || json.code === 'kv_not_bound') {
                return { ok: false, reason: 'kv_not_bound', status: res.status, error: json.error || 'Cloud database binding pending.' };
            }
            return { ok: false, reason: 'server_error', status: res.status, error: json.error || `Cloud save HTTP ${res.status}` };
        }
        if (pendingKey) {
            try { localStorage.removeItem(pendingKey); } catch (_) {}
        }
        return { ok: true, count: json.count, updatedAt: json.updatedAt };
    } catch (err) {
        return { ok: false, reason: 'network', status: 0, error: err && err.message ? err.message : 'Network error' };
    }
}

window.LiveIpoCloudDemat = {
    WORKER_URL: USER_CLOUD_WORKER_URL,
    getSessionUser,
    getSessionToken: getUserSessionToken,
    getStorageKey: getUserStorageKey,
    getPendingKey: getUserPendingKey,
    fetchDematAccounts: fetchDematAccountsFromCloud,
    saveDematAccounts: saveDematAccountsToCloud,
    hasPendingSync: (userKey) => {
        const pk = getUserPendingKey(userKey);
        return Boolean(pk && localStorage.getItem(pk) === '1');
    },
    clearPendingSync: (userKey) => {
        const pk = getUserPendingKey(userKey);
        if (pk) localStorage.removeItem(pk);
    },
    async checkStoreHealth() {
        try {
            const res = await fetch(`${USER_CLOUD_WORKER_URL}/user-store/health?t=${Date.now()}`, { cache: 'no-store' });
            if (!res.ok) return { ok: false, kvBound: false };
            return await res.json();
        } catch (_) {
            return { ok: false, kvBound: false };
        }
    }
};

window.deleteCurrentUserCloudAccount = async function() {
    const token = getUserSessionToken();
    if (!token) return false;
    try {
        const res = await fetch(`${USER_CLOUD_WORKER_URL}/user-auth/delete`, {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${token}` }
        });
        const json = await res.json().catch(() => ({}));
        return Boolean(res.ok && json.ok);
    } catch (_) {
        return false;
    }
};

window.handleGoogleSignIn = function(response) {
    if (!response || !response.credential) return;
    const idToken = response.credential;
    const payload = parseJwt(idToken);
    if (!payload) return;

    const user = {
        id: payload.sub,
        name: payload.name || payload.given_name || "User",
        email: (payload.email || "").toLowerCase(),
        provider: "google",
        avatar: payload.picture || ""
    };
    // Immediately reflect login in UI while exchanging JWT for verified permanent server session token
    saveUserSession(user, '');
    exchangeGoogleTokenForSession(idToken)
        .then((res) => {
            const verifiedUser = {
                ...user,
                ...(res.user || {}),
                avatar: (res.user && res.user.avatar) || user.avatar
            };
            saveUserSession(verifiedUser, res.sessionToken);
            console.log(`✓ Verified cloud session established for ${verifiedUser.email}`);
        })
        .catch((err) => {
            console.warn('Google session verification failed:', err.message || err);
        });
};

window.handleCustomLogin = function(emailOrId, name) {
    const clean = (emailOrId || '').trim().toLowerCase();
    if (!clean) return;
    openAuthModal('login', true);
    const emailEl = document.getElementById('authModalEmail');
    if (emailEl) emailEl.value = clean;
};

window.handleUserLogout = function() {
    localStorage.removeItem('live_ipo_user');
    localStorage.removeItem(USER_SESSION_TOKEN_KEY);
    if (typeof hideTermsGateModal === 'function') hideTermsGateModal();
    if (window.google && google.accounts && google.accounts.id) {
        google.accounts.id.disableAutoSelect();
    }
    renderUserAuthState();
    window.dispatchEvent(new CustomEvent('live_ipo_auth_changed', { detail: { user: null, sessionReady: false } }));
};

function ensureHeaderAltLoginButton() {
    const authSection = document.querySelector('.user-auth-section');
    if (!authSection || document.getElementById('appleEmailLoginBtn')) return;

    const badge = document.getElementById('userProfileBadge');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = 'appleEmailLoginBtn';
    btn.className = 'btn-alt-login-pill';
    btn.title = 'Sign in with Apple iCloud or Email (Free)';
    btn.innerHTML = `<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/></svg><span>Apple / Email</span>`;
    btn.addEventListener('click', () => openAuthModal('login', true));

    if (badge) {
        authSection.insertBefore(btn, badge);
    } else {
        authSection.appendChild(btn);
    }
}

function ensureAuthModalDom() {
    if (document.getElementById('liveIpoAuthModal')) return;

    const modal = document.createElement('div');
    modal.id = 'liveIpoAuthModal';
    modal.className = 'auth-modal-overlay';
    modal.innerHTML = `
        <div class="auth-modal-card" role="dialog" aria-modal="true" aria-labelledby="authModalTitle">
            <button type="button" class="auth-modal-close" id="authModalCloseBtn" aria-label="Close">✕</button>
            <div class="auth-modal-header">
                <img src="liveipo-logo.jpg" alt="LiveIPO" class="auth-modal-logo-img">
                <h2 id="authModalTitle">Welcome to Live IPO</h2>
                <p>Sign in free with Google, Apple (<code>@icloud.com</code>), or any Email</p>
            </div>

            <div class="auth-google-box">
                <div id="modalGoogleSignInBtn" class="auth-google-mount"></div>
            </div>

            <div class="auth-modal-divider">
                <span>or Apple / iCloud &amp; Other Email</span>
            </div>

            <div class="auth-modal-tabs">
                <button type="button" class="auth-tab-btn active" id="authTabLogin" data-mode="login">Login</button>
                <button type="button" class="auth-tab-btn" id="authTabSignup" data-mode="signup">Create Account</button>
            </div>

            <form id="authModalEmailForm" class="auth-modal-form" novalidate>
                <div id="authModalNameWrap" class="auth-input-group" style="display: none;">
                    <label for="authModalName">Full Name</label>
                    <input type="text" id="authModalName" name="liveipo_auth_name" placeholder="e.g. Mehul Patel" autocomplete="name">
                </div>

                <div class="auth-input-group">
                    <label for="authModalEmail">Apple / iCloud or Email ID</label>
                    <input type="email" id="authModalEmail" name="liveipo_auth_email" placeholder="e.g. name@icloud.com or yahoo.com" autocomplete="email" required>
                    <div class="auth-domain-chips">
                        <button type="button" class="auth-chip" data-domain="@icloud.com">@icloud.com</button>
                        <button type="button" class="auth-chip" data-domain="@me.com">@me.com</button>
                        <button type="button" class="auth-chip" data-domain="@yahoo.com">@yahoo.com</button>
                    </div>
                </div>

                <div class="auth-input-group">
                    <label for="authModalPassword">Password (min. 4 characters)</label>
                    <div class="auth-password-wrap">
                        <input type="password" id="authModalPassword" name="liveipo_auth_password" placeholder="Enter password" autocomplete="current-password" required>
                        <button type="button" id="authTogglePasswordBtn" class="auth-eye-btn" title="Show/Hide Password" aria-label="Show Password">👁️</button>
                    </div>
                </div>

                <div id="authModalAlert" class="auth-modal-alert" style="display: none;"></div>

                <button type="submit" id="authModalSubmitBtn" class="auth-modal-submit-btn">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16.365 1.43c0 1.14-.493 2.27-1.177 3.08-.744.9-1.99 1.57-2.987 1.57-.12 0-.23-.02-.3-.03-.01-.06-.04-.22-.04-.39 0-1.15.572-2.27 1.206-2.98.804-.94 2.142-1.64 3.248-1.68.03.13.05.28.05.43zm4.565 15.71c-.03.07-.463 1.58-1.518 3.12-.945 1.34-1.94 2.71-3.43 2.71-1.517 0-1.9-.88-3.63-.88-1.698 0-2.302.91-3.67.91-1.377 0-2.332-1.26-3.428-2.8-1.287-1.82-2.323-4.63-2.323-7.28 0-4.28 2.797-6.55 5.552-6.55 1.448 0 2.675.95 3.6.95.865 0 2.222-1.01 3.902-1.01.613 0 2.886.06 4.374 2.19-.13.09-2.383 1.37-2.383 4.19 0 3.26 2.854 4.42 2.955 4.45z"/></svg>
                    <span id="authModalSubmitText">Continue with Email / iCloud</span>
                </button>
                <p style="font-size:11px;color:#64748b;text-align:center;margin:10px 0 0;line-height:1.45;">
                    After sign-in, you must accept our
                    <a href="terms-conditions.html" target="_blank" rel="noopener" style="color:#2563eb;font-weight:600;text-decoration:none;">Terms &amp; Conditions</a>,
                    <a href="privacy-policy.html" target="_blank" rel="noopener" style="color:#2563eb;font-weight:600;text-decoration:none;">Privacy Policy</a> &amp;
                    <a href="disclaimer.html" target="_blank" rel="noopener" style="color:#2563eb;font-weight:600;text-decoration:none;">Disclaimer</a>.
                </p>
            </form>
        </div>
    `;
    document.body.appendChild(modal);

    modal.addEventListener('click', (e) => {
        if (e.target === modal) closeAuthModal();
    });
    document.getElementById('authModalCloseBtn').addEventListener('click', closeAuthModal);
    document.getElementById('authTabLogin').addEventListener('click', () => setAuthModalMode('login'));
    document.getElementById('authTabSignup').addEventListener('click', () => setAuthModalMode('signup'));

    document.getElementById('authTogglePasswordBtn').addEventListener('click', () => {
        const inp = document.getElementById('authModalPassword');
        if (!inp) return;
        inp.type = inp.type === 'password' ? 'text' : 'password';
    });

    modal.querySelectorAll('.auth-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            const emailEl = document.getElementById('authModalEmail');
            const domain = chip.getAttribute('data-domain') || '';
            if (!emailEl) return;
            const localPart = emailEl.value.split('@')[0].trim();
            emailEl.value = localPart ? `${localPart}${domain}` : domain;
            emailEl.focus();
            if (!localPart && emailEl.setSelectionRange) {
                emailEl.setSelectionRange(0, 0);
            }
        });
    });

    document.getElementById('authModalEmailForm').addEventListener('submit', handleEmailPasswordSubmit);
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && modal.classList.contains('open')) {
            closeAuthModal();
        }
    });
}

function showAuthModalAlert(msg, type = 'error') {
    const el = document.getElementById('authModalAlert');
    if (!el) return;
    if (!msg) {
        el.style.display = 'none';
        el.innerText = '';
        return;
    }
    el.className = `auth-modal-alert ${type === 'info' ? 'info' : 'error'}`;
    el.innerText = msg;
    el.style.display = 'block';
}

function setAuthModalMode(mode) {
    activeAuthModalMode = mode === 'signup' ? 'signup' : 'login';
    const isSignup = activeAuthModalMode === 'signup';
    const nameWrap = document.getElementById('authModalNameWrap');
    const passInput = document.getElementById('authModalPassword');
    const submitText = document.getElementById('authModalSubmitText');
    const tabLogin = document.getElementById('authTabLogin');
    const tabSignup = document.getElementById('authTabSignup');

    if (nameWrap) nameWrap.style.display = isSignup ? 'block' : 'none';
    if (passInput) passInput.autocomplete = isSignup ? 'new-password' : 'current-password';
    if (submitText) submitText.innerText = isSignup ? 'Create Free Account & Login' : 'Login with Email / iCloud';
    if (tabLogin) tabLogin.classList.toggle('active', !isSignup);
    if (tabSignup) tabSignup.classList.toggle('active', isSignup);
    showAuthModalAlert('', 'error');
}

window.openAuthModal = function(mode = 'login', focusEmail = false) {
    ensureAuthModalDom();
    const emailEl = document.getElementById('authModalEmail');
    const passEl = document.getElementById('authModalPassword');
    // Clear unintended non-email browser autofill (e.g. saved admin username)
    if (emailEl && emailEl.value && !emailEl.value.includes('@')) {
        emailEl.value = '';
        if (passEl) passEl.value = '';
    }
    setAuthModalMode(mode);
    const modal = document.getElementById('liveIpoAuthModal');
    if (modal) modal.classList.add('open');
    renderGoogleSignInButtons();
    if (focusEmail) {
        setTimeout(() => {
            const targetId = mode === 'signup' ? 'authModalName' : 'authModalEmail';
            document.getElementById(targetId)?.focus();
        }, 120);
    }
};

window.closeAuthModal = function() {
    const modal = document.getElementById('liveIpoAuthModal');
    if (modal) modal.classList.remove('open');
};

async function handleEmailPasswordSubmit(e) {
    e.preventDefault();
    showAuthModalAlert('', 'error');

    const nameEl = document.getElementById('authModalName');
    const emailEl = document.getElementById('authModalEmail');
    const passEl = document.getElementById('authModalPassword');
    const submitBtn = document.getElementById('authModalSubmitBtn');
    const submitTxt = document.getElementById('authModalSubmitText');

    const email = (emailEl?.value || '').trim().toLowerCase();
    const password = passEl?.value || '';
    const fullName = (nameEl?.value || '').trim();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        showAuthModalAlert('Please enter a valid Email ID (e.g. name@icloud.com).');
        emailEl?.focus();
        return;
    }
    if (password.length < 4) {
        showAuthModalAlert('Please enter a password of at least 4 characters.');
        passEl?.focus();
        return;
    }

    const isSignup = activeAuthModalMode === 'signup';
    if (isSignup && fullName.length < 2) {
        showAuthModalAlert('Please enter your full name (at least 2 characters).');
        nameEl?.focus();
        return;
    }

    const origText = submitTxt ? submitTxt.innerText : '';
    if (submitBtn) submitBtn.disabled = true;
    if (submitTxt) submitTxt.innerText = isSignup ? 'Creating account...' : 'Verifying...';

    try {
        const endpoint = isSignup ? '/user-auth/signup' : '/user-auth/login';
        const res = await fetch(`${USER_CLOUD_WORKER_URL}${endpoint}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(isSignup ? { name: fullName, email, password } : { email, password })
        });
        const json = await res.json().catch(() => ({}));

        if (!res.ok || !json.ok) {
            if (json.code === 'already_exists') {
                setAuthModalMode('login');
                showAuthModalAlert('This email is already registered. Please enter your password to log in.', 'info');
                passEl?.focus();
                return;
            }
            if (json.code === 'not_found') {
                setAuthModalMode('signup');
                showAuthModalAlert('No account found for this email. Enter your name and password below to create a free account.', 'info');
                nameEl?.focus();
                return;
            }
            showAuthModalAlert(json.error || `Unable to ${isSignup ? 'create account' : 'log in'} (HTTP ${res.status}).`);
            return;
        }

        const provider = (json.user && json.user.provider) || (isAppleEmailDomain(email) ? 'apple_email' : 'email');
        const displayName = (json.user && json.user.name) || fullName || email.split('@')[0];
        saveUserSession({
            id: (json.user && json.user.id) || ('email_' + encodeURIComponent(email)),
            name: displayName,
            email,
            provider,
            avatar: buildInitialsAvatar(displayName, provider)
        }, json.sessionToken);
    } catch (err) {
        console.error('Auth error:', err);
        showAuthModalAlert('Unable to connect to the cloud server. Please check your internet and try again.');
    } finally {
        if (submitBtn) submitBtn.disabled = false;
        if (submitTxt) {
            submitTxt.innerText = activeAuthModalMode === 'signup'
                ? 'Create Free Account & Login'
                : 'Login with Email / iCloud';
        }
    }
}

function isAppGoogleBridgeNeeded() {
    if (typeof window === 'undefined') return false;
    if (window.__LIVEIPO_APP_MODE__ === true) return true;
    if (window.Capacitor && typeof window.Capacitor.isNativePlatform === 'function' && window.Capacitor.isNativePlatform()) {
        return true;
    }
    if (window.location.protocol === 'capacitor:' || window.location.protocol === 'ionic:') return true;
    return /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname || '');
}

window.openAppGoogleAuthBridge = function () {
    const bridgeUrl = 'https://mehul2687.github.io/live-ipo-website/app-auth.html?v=2026.12.27.4';
    window.open(bridgeUrl, '_blank', 'noopener');
};

function renderAppGoogleBridgeButtons() {
    const targets = [
        { id: 'googleSignInBtn', compact: true },
        { id: 'modalGoogleSignInBtn', compact: false },
        { id: 'dematGoogleSignInBtn', compact: false }
    ];
    targets.forEach(({ id, compact }) => {
        const el = document.getElementById(id);
        if (!el || el.querySelector('.btn-google-app-bridge')) return;
        el.innerHTML = `
            <button type="button" class="btn-google-app-bridge" onclick="window.openAppGoogleAuthBridge()" style="display:inline-flex;align-items:center;justify-content:center;gap:9px;width:${compact ? 'auto' : '300px'};max-width:100%;height:${compact ? '36px' : '42px'};padding:0 16px;background:#ffffff;color:#0f172a;border:1px solid #dadce0;border-radius:${compact ? '999px' : '6px'};font-size:${compact ? '12.5px' : '14px'};font-weight:600;cursor:pointer;font-family:inherit;">
                <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.2-1.4 3.6-5.5 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.9 1.5l2.7-2.6C16.9 3 14.7 2 12 2 6.5 2 2 6.5 2 12s4.5 10 10 10c5.8 0 9.6-4.1 9.6-9.8 0-.7-.1-1.2-.2-1.7H12z"/>
                </svg>
                <span>Continue with Google</span>
            </button>
        `;
    });
}

function renderGoogleSignInButtons() {
    if (isAppGoogleBridgeNeeded()) {
        renderAppGoogleBridgeButtons();
        return;
    }
    if (!(window.google && google.accounts && google.accounts.id)) return;

    const targets = [
        {
            id: 'googleSignInBtn',
            opts: { type: 'standard', theme: 'outline', size: 'medium', text: 'signin_with', shape: 'pill', logo_alignment: 'left' }
        },
        {
            id: 'modalGoogleSignInBtn',
            opts: { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', width: 320 }
        },
        {
            id: 'dematGoogleSignInBtn',
            opts: { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center', width: 300 }
        }
    ];

    targets.forEach(({ id, opts }) => {
        const el = document.getElementById(id);
        if (el && el.childElementCount === 0) {
            try {
                google.accounts.id.renderButton(el, opts);
            } catch (e) {
                console.warn(`GIS renderButton (${id}) skipped:`, e);
            }
        }
    });
}

function renderUserAuthState() {
    ensureHeaderAltLoginButton();

    const userStr = localStorage.getItem('live_ipo_user');
    const btnContainer = document.getElementById('googleSignInBtn');
    const altBtn = document.getElementById('appleEmailLoginBtn');
    const badge = document.getElementById('userProfileBadge');
    const avatarImg = document.getElementById('userAvatarImg');
    const nameText = document.getElementById('userNameText');

    if (userStr) {
        try {
            const user = JSON.parse(userStr);
            if (btnContainer) btnContainer.style.display = 'none';
            if (altBtn) altBtn.style.display = 'none';
            if (badge) badge.style.display = 'inline-flex';
            if (avatarImg) avatarImg.src = user.avatar || buildInitialsAvatar(user.name, user.provider);
            if (nameText) nameText.innerText = user.name || "User";
            return;
        } catch (e) {
            console.error("User state parse error:", e);
        }
    }

    if (badge) badge.style.display = 'none';
    if (btnContainer) btnContainer.style.display = 'block';
    if (altBtn) altBtn.style.display = 'inline-flex';
    renderGoogleSignInButtons();
}

// ==========================================================
// LEGAL PAGES HYDRATION & MANDATORY LOGIN TERMS CONSENT GATE
// ==========================================================
const LEGAL_CFG_CACHE_KEY = "live_ipo_legal_cfg_v1";
const LEGAL_DEFAULT_FALLBACK = {
    version: "1.0",
    effectiveDate: "December 31, 2026",
    entityName: "Live IPO (liveipo.in)",
    officialEmail: "support@liveipo.in",
    jurisdiction: "Ahmedabad, Gujarat, India",
    grievanceDays: 30
};

function sanitizeLegalHtml(rawHtml) {
    if (!rawHtml || typeof rawHtml !== 'string') return '';
    try {
        const doc = new DOMParser().parseFromString(rawHtml, 'text/html');
        doc.querySelectorAll('script, iframe, object, embed, style, link, meta, form').forEach(el => el.remove());
        doc.querySelectorAll('*').forEach(el => {
            Array.from(el.attributes).forEach(attr => {
                const n = attr.name.toLowerCase();
                const v = String(attr.value || '').trim().toLowerCase();
                if (n.startsWith('on')) el.removeAttribute(attr.name);
                if ((n === 'href' || n === 'src') && v.startsWith('javascript:')) el.removeAttribute(attr.name);
            });
        });
        return doc.body.innerHTML;
    } catch (_) {
        return rawHtml.replace(/<script[\s\S]*?<\/script>/gi, '').replace(/\son\w+\s*=\s*["'][^"']*["']/gi, '');
    }
}

function getTermsAckStorageKey(user) {
    const raw = String((user && (user.email || user.id)) || '').trim().toLowerCase();
    return raw ? `live_ipo_terms_ack_${encodeURIComponent(raw)}` : '';
}

function isLegalDocumentPage() {
    const p = (window.location.pathname || '').toLowerCase();
    return /\/(terms-conditions|privacy-policy|disclaimer)\.html$/i.test(p) || Boolean(document.body && document.body.getAttribute('data-legal-page'));
}

async function fetchActiveLegalConfig({ forceFresh = false } = {}) {
    if (!forceFresh) {
        try {
            const cached = JSON.parse(sessionStorage.getItem(LEGAL_CFG_CACHE_KEY) || 'null');
            if (cached && cached.ts && (Date.now() - cached.ts) < 60000 && cached.data) {
                return cached.data;
            }
        } catch (_) {}
    }

    const saveCache = (cfg) => {
        try { sessionStorage.setItem(LEGAL_CFG_CACHE_KEY, JSON.stringify({ ts: Date.now(), data: cfg })); } catch (_) {}
        return cfg;
    };

    try {
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        const tid = ctrl ? setTimeout(() => ctrl.abort(), 5000) : null;
        const res = await fetch(`${USER_CLOUD_WORKER_URL}/legal-pages?t=${Date.now()}`, ctrl ? { cache: 'no-store', signal: ctrl.signal } : { cache: 'no-store' });
        if (tid) clearTimeout(tid);
        if (res && res.ok) {
            const json = await res.json().catch(() => null);
            if (json && json.ok && json.legal && typeof json.legal === 'object') {
                return saveCache({ ...LEGAL_DEFAULT_FALLBACK, ...json.legal });
            }
        }
    } catch (_) {}

    try {
        const localRes = await fetch(`./legal-data.json?t=${Date.now()}`, { cache: 'no-store' });
        if (localRes && localRes.ok) {
            const localJson = await localRes.json().catch(() => null);
            if (localJson && typeof localJson === 'object') {
                return saveCache({ ...LEGAL_DEFAULT_FALLBACK, ...localJson });
            }
        }
    } catch (_) {}

    return LEGAL_DEFAULT_FALLBACK;
}

async function hydrateLegalPageIfNeeded() {
    const pageType = document.body ? document.body.getAttribute('data-legal-page') : '';
    if (!pageType) return;
    const cfg = await fetchActiveLegalConfig({ forceFresh: true });
    if (!cfg) return;

    const verEl = document.getElementById('legalVersionBadge');
    const effEl = document.getElementById('legalEffectiveDate');
    const entEl = document.getElementById('legalEntityName');
    const emailEl = document.getElementById('legalOfficialEmailLink');
    const noticeEmailEl = document.getElementById('legalNoticeEmailLink');
    const daysEl = document.getElementById('legalNoticeDaysText');
    const jurEl = document.getElementById('legalJurisdictionText');
    const bodyEl = document.getElementById('legalBodyContainer');

    if (verEl && cfg.version) verEl.textContent = cfg.version;
    if (effEl && cfg.effectiveDate) effEl.textContent = cfg.effectiveDate;
    if (entEl && cfg.entityName) entEl.textContent = cfg.entityName;
    if (emailEl && cfg.officialEmail) {
        emailEl.textContent = cfg.officialEmail;
        emailEl.href = `mailto:${cfg.officialEmail}`;
    }
    if (noticeEmailEl && cfg.officialEmail) {
        noticeEmailEl.textContent = cfg.officialEmail;
        noticeEmailEl.href = `mailto:${cfg.officialEmail}`;
    }
    if (daysEl && cfg.grievanceDays) daysEl.textContent = String(cfg.grievanceDays);
    if (jurEl && cfg.jurisdiction) jurEl.textContent = cfg.jurisdiction;

    const htmlKey = pageType === 'terms' ? 'termsHtml' : (pageType === 'privacy' ? 'privacyHtml' : 'disclaimerHtml');
    if (bodyEl && cfg[htmlKey] && String(cfg[htmlKey]).trim().length > 40) {
        bodyEl.innerHTML = sanitizeLegalHtml(cfg[htmlKey]);
    }
}

function hideTermsGateModal() {
    const modal = document.getElementById('liveIpoTermsGateModal');
    if (modal) modal.classList.remove('open');
    document.body.classList.remove('terms-gate-locked');
}

function ensureTermsGateModalDom(cfg) {
    let modal = document.getElementById('liveIpoTermsGateModal');
    if (!modal) {
        modal = document.createElement('div');
        modal.id = 'liveIpoTermsGateModal';
        modal.className = 'terms-gate-backdrop';
        modal.setAttribute('role', 'dialog');
        modal.setAttribute('aria-modal', 'true');
        modal.setAttribute('aria-labelledby', 'termsGateTitle');
        modal.innerHTML = `
            <div class="terms-gate-card">
                <div class="terms-gate-head">
                    <div>
                        <div class="terms-gate-eyebrow">MANDATORY LEGAL AGREEMENT</div>
                        <h2 id="termsGateTitle">Accept Terms &amp; Disclaimer</h2>
                    </div>
                    <span class="terms-gate-ver" id="termsGateVerBadge">v1.0</span>
                </div>
                <div class="terms-gate-notice">
                    <strong>⚠️ Not SEBI-Registered &bull; Educational Only:</strong>
                    <span id="termsGateEntity">Live IPO (liveipo.in)</span> provides IPO &amp; market data strictly for educational and informational purposes. It is <strong>not</strong> investment advice.
                </div>
                <div class="terms-gate-links">
                    <a href="terms-conditions.html" target="_blank" rel="noopener">📜 Terms &amp; Conditions ↗</a>
                    <a href="privacy-policy.html" target="_blank" rel="noopener">🔒 Privacy Policy ↗</a>
                    <a href="disclaimer.html" target="_blank" rel="noopener">⚠️ Risk Disclaimer ↗</a>
                </div>
                <p class="terms-gate-meta">
                    Before initiating any grievance or legal claim, you must send a written notice to
                    <a id="termsGateEmailLink" href="mailto:support@liveipo.in">support@liveipo.in</a>
                    and allow a mandatory <strong id="termsGateDays">30</strong>-day resolution window. Jurisdiction:
                    <strong id="termsGateJur">Ahmedabad, Gujarat, India</strong>.
                </p>
                <label class="terms-gate-check">
                    <input type="checkbox" id="termsGateAgreeChk">
                    <span>I have read and agree to the <strong>Terms &amp; Conditions</strong>, <strong>Privacy Policy</strong>, and <strong>Risk Disclaimer</strong>. I understand Live IPO is NOT SEBI-registered and agree to the mandatory 30-day written notice clause.</span>
                </label>
                <div id="termsGateError" class="terms-gate-err" style="display:none;"></div>
                <div class="terms-gate-actions">
                    <button type="button" id="termsGateDeclineBtn" class="btn-terms-decline">🚪 Decline &amp; Logout</button>
                    <button type="button" id="termsGateAcceptBtn" class="btn-terms-agree" disabled>✅ I Agree &amp; Continue</button>
                </div>
            </div>
        `;
        document.body.appendChild(modal);

        const chk = document.getElementById('termsGateAgreeChk');
        const acceptBtn = document.getElementById('termsGateAcceptBtn');
        const declineBtn = document.getElementById('termsGateDeclineBtn');
        chk.addEventListener('change', () => {
            acceptBtn.disabled = !chk.checked;
        });
        declineBtn.addEventListener('click', () => {
            if (typeof window.handleUserLogout === 'function') window.handleUserLogout();
        });
        acceptBtn.addEventListener('click', async () => {
            if (!chk.checked) return;
            const user = getSessionUser();
            if (!user) { hideTermsGateModal(); return; }
            const targetVer = modal.getAttribute('data-terms-ver') || '1.0';
            const errEl = document.getElementById('termsGateError');
            acceptBtn.disabled = true;
            acceptBtn.textContent = 'Saving consent...';
            if (errEl) errEl.style.display = 'none';

            try {
                const token = getUserSessionToken();
                if (token) {
                    const res = await fetch(`${USER_CLOUD_WORKER_URL}/user-legal/accept`, {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ version: targetVer })
                    });
                    if (!res.ok) {
                        const j = await res.json().catch(() => ({}));
                        if (res.status !== 503) {
                            console.warn('Legal accept cloud save warning:', j.error || res.status);
                        }
                    }
                }
            } catch (err) {
                console.warn('Legal accept offline fallback:', err && err.message ? err.message : err);
            }

            const key = getTermsAckStorageKey(user);
            if (key) {
                try {
                    localStorage.setItem(key, JSON.stringify({ version: targetVer, acceptedAt: new Date().toISOString() }));
                } catch (_) {}
            }
            acceptBtn.textContent = '✅ I Agree & Continue';
            hideTermsGateModal();
        });
    }

    const ver = (cfg && cfg.version) || '1.0';
    modal.setAttribute('data-terms-ver', ver);
    const vEl = document.getElementById('termsGateVerBadge');
    const entEl = document.getElementById('termsGateEntity');
    const emEl = document.getElementById('termsGateEmailLink');
    const dEl = document.getElementById('termsGateDays');
    const jEl = document.getElementById('termsGateJur');
    if (vEl) vEl.textContent = `v${ver}`;
    if (entEl && cfg.entityName) entEl.textContent = cfg.entityName;
    if (emEl && cfg.officialEmail) {
        emEl.textContent = cfg.officialEmail;
        emEl.href = `mailto:${cfg.officialEmail}`;
    }
    if (dEl && cfg.grievanceDays) dEl.textContent = String(cfg.grievanceDays);
    if (jEl && cfg.jurisdiction) jEl.textContent = cfg.jurisdiction;
    const chk = document.getElementById('termsGateAgreeChk');
    const acceptBtn = document.getElementById('termsGateAcceptBtn');
    if (chk) chk.checked = false;
    if (acceptBtn) {
        acceptBtn.disabled = true;
        acceptBtn.textContent = '✅ I Agree & Continue';
    }
    return modal;
}

async function checkAndEnforceTermsGate({ forceCheckServer = false } = {}) {
    if (typeof window === 'undefined' || /\/(admin|login)\.html$/i.test(window.location.pathname || '')) return;
    if (isLegalDocumentPage()) {
        hideTermsGateModal();
        return;
    }
    const user = getSessionUser();
    if (!user) {
        hideTermsGateModal();
        return;
    }

    const cfg = await fetchActiveLegalConfig({ forceFresh: forceCheckServer });
    const requiredVer = String((cfg && cfg.version) || '1.0').trim();
    const ackKey = getTermsAckStorageKey(user);
    let localAckVer = '';
    if (ackKey) {
        try {
            const parsed = JSON.parse(localStorage.getItem(ackKey) || 'null');
            if (parsed && parsed.version) localAckVer = String(parsed.version).trim();
        } catch (_) {}
    }

    const alreadyLocal = localAckVer === requiredVer;
    if (!alreadyLocal) {
        const modal = ensureTermsGateModalDom(cfg);
        modal.classList.add('open');
        document.body.classList.add('terms-gate-locked');
    } else {
        hideTermsGateModal();
    }

    // Verify with Cloudflare KV when signed in with session token (cross-device sync & version bump detection)
    const token = getUserSessionToken();
    if (token && (forceCheckServer || !alreadyLocal)) {
        try {
            const res = await fetch(`${USER_CLOUD_WORKER_URL}/user-legal/status?t=${Date.now()}`, {
                cache: 'no-store',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res && res.ok) {
                const json = await res.json().catch(() => null);
                if (json && json.ok) {
                    const serverVer = String(json.currentVersion || requiredVer).trim();
                    const userAck = String(json.acceptedVersion || '').trim();
                    if (userAck && userAck === serverVer) {
                        if (ackKey) {
                            try {
                                localStorage.setItem(ackKey, JSON.stringify({ version: userAck, acceptedAt: json.acceptedAt || new Date().toISOString() }));
                            } catch (_) {}
                        }
                        hideTermsGateModal();
                    } else if (serverVer !== requiredVer || !alreadyLocal) {
                        const freshCfg = serverVer !== requiredVer ? await fetchActiveLegalConfig({ forceFresh: true }) : cfg;
                        const modal = ensureTermsGateModalDom({ ...freshCfg, version: serverVer });
                        modal.classList.add('open');
                        document.body.classList.add('terms-gate-locked');
                    }
                }
            }
        } catch (_) {}
    }
}

function initGoogleSignIn() {
    ensureAuthModalDom();
    renderUserAuthState();
    hydrateLegalPageIfNeeded();
    checkAndEnforceTermsGate();

    if (isAppGoogleBridgeNeeded()) {
        renderAppGoogleBridgeButtons();
        return;
    }

    let attempts = 0;
    const checkGis = setInterval(() => {
        attempts++;
        if (window.google && google.accounts && google.accounts.id) {
            clearInterval(checkGis);
            try {
                google.accounts.id.initialize({
                    client_id: GOOGLE_CLIENT_ID,
                    callback: window.handleGoogleSignIn,
                    auto_select: false,
                    cancel_on_tap_outside: true
                });

                renderGoogleSignInButtons();

                if (!localStorage.getItem('live_ipo_user')) {
                    google.accounts.id.prompt();
                }
            } catch (err) {
                console.error("GIS initialization error:", err);
            }
        } else if (attempts > 30) {
            clearInterval(checkGis);
        }
    }, 200);
}

// Auto init on page load
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initGoogleSignIn);
} else {
    initGoogleSignIn();
}