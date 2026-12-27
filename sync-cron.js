import axios from "axios";
import * as cheerio from "cheerio";
import dns from "dns";
import fs from "fs";
import { fetchAndSaveFiiDiiData } from "./scrape_fii_dii.mjs";
import { fetchAndSaveFnoData } from "./scrape_fii_fno.mjs";
import { scrapeIndices } from "./scrape_indices.mjs";
import { scrapeIndexStocks } from "./scrape_index_stocks.mjs";

if (dns.setDefaultResultOrder) {
    dns.setDefaultResultOrder('ipv4first');
}

const ADMIN_BIN_ID = "6aaf80f9ac6210605ae1bce6";
const ADMIN_API_KEY = "$2a$10$Pl5b/ekYZXhRBmQVY6DwieMC10GztytHM9d7CnR0zqmje7BWYj6yC";

const httpHeaders = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
};

const MASTER_REGISTRARS = [
    { id: "BIGSHARE", name: "Bigshare Services Private Limited", website: "bigshareonline.com", url: "https://ipo.bigshareonline.com/IPO_Status.html", match: s => s.includes("BIGSHARE") },
    { id: "MUFG", name: "MUFG Intime India Private Limited", website: "in.mpms.mufg.com", url: "https://in.mpms.mufg.com/Initial_Offer/public-issues.html", match: s => s.includes("MPMS.MUFG") || s.includes("MUFG") || s.includes("LINKINTIME") || s.includes("LINK-INTIME") || s.includes("LINK INTIME") },
    { id: "KFIN", name: "Kfin Technologies Private Limited", website: "kfintech.com", url: "https://ipostatus.kfintech.com/", match: s => s.includes("KFIN") || s.includes("KOSMIC") || s.includes("KPRISM") || s.includes("KARVY") },
    { id: "MAASHITLA", name: "Maashitla Securities Private Limited", website: "maashitla.com", url: "https://maashitla.com/allotment-status/public-issues", match: s => s.includes("MAASHITLA") },
    { id: "SKYLINE", name: "Skyline Financial Services Private Limited", website: "skylinerta.com", url: "https://www.skylinerta.com/ipo.php", match: s => s.includes("SKYLINERTA") || s.includes("SKYLINE") },
    { id: "PURVA", name: "Purva Sharegistry (India) Private Limited", website: "purvashare.com", url: "https://www.purvashare.com/investor-service/ipo-query", match: s => s.includes("PURVA") },
    { id: "CAMEO", name: "Cameo Corporate Services Limited", website: "cameoindia.com", url: "https://ipostatus1.cameoindia.com/", match: s => s.includes("CAMEO") },
    { id: "SATELLITE", name: "Satellite Corporate Services Private Limited", website: "satellitecorporate.com", url: "https://www.satellitecorporate.com/ipo-query.php", match: s => s.includes("SATELLITE") },
    { id: "ABHIPRA", name: "Abhipra Capital Limited", website: "abhipra.com", url: "https://www.abhipra.com/ipo-status", match: s => s.includes("ABHIPRA") },
    { id: "ACCURATE", name: "Accurate Securities & Registry Private Limited", website: "accuratesecurities.com", url: "https://www.accuratesecurities.com/ipo-details.php", match: s => s.includes("ACCURATE") },
    { id: "BEETALFC", name: "Beetal Financial & Computer Services (P) Limited", website: "beetal.in", url: "https://beetal.in/investor-services/#IPO_Allotment_Status", match: s => s.includes("BEETAL") },
    { id: "ALANKIT", name: "Alankit Assignments Ltd", website: "alankit.com", url: "https://ipo.alankit.com/", match: s => s.includes("ALANKIT") },
    { id: "ANKIT", name: "Ankit Consultancy Pvt.Ltd", website: "ankitonline.com", url: "https://www.ankitonline.com/PublicIssue/FrmPublicIssue.aspx", match: s => /\bANKIT\b/.test(s) || s.includes("ANKITONLINE") },
    { id: "INTEGRATED", name: "Integrated Registry Management Services (P) Limited", website: "integratedregistry.in", url: "https://www.integratedregistry.in/IRMS_V2/IPOListing.aspx", match: s => s.includes("INTEGRATED") },
    { id: "MUDRA", name: "Mudra RTA Ventures Private Limited", website: "mudrarta.com", url: "https://mudrarta.com/ipo.php", match: s => s.includes("MUDRA") },
    { id: "MAS", name: "Mas Services Limited", website: "masserv.com", url: "https://www.masserv.com/opt.asp", match: s => s.includes("MASSERV") || /\bMAS\b/.test(s) },
    { id: "NSE", name: "NSE India IPO Bid Verification", website: "nseindia.in", url: "https://www.nseindia.in/invest/check-trades-bids-verify-ipo-bids", match: s => s.includes("NSEINDIA") || /\bNSE\b/.test(s) },
    { id: "BSE", name: "BSE India IPO Status Portal", website: "bseindia.com", url: "https://www.bseindia.com/investors/appli_check", match: s => s.includes("BSEINDIA") || /\bBSE\b/.test(s) }
];

function resolveMasterRegistrar(rawName = "", rawUrl = "") {
    const combined = `${rawName || ""} ${rawUrl || ""}`.toUpperCase();
    if (!combined.trim()) return null;
    for (const reg of MASTER_REGISTRARS) {
        if (reg.match(combined)) return reg;
    }
    return null;
}

function cleanRegistrarDomain(rawUrl = "") {
    try {
        const u = new URL(/^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`);
        return u.hostname.replace(/^www\./i, "");
    } catch {
        return "";
    }
}

function extractChittorgarhRegistrar($) {
    let rawName = "";
    let rawUrl = "";
    let regMobile = "";
    let regEmail = "";

    const regNameEl = $("a.registrar-name").first();
    let regScope = null;
    if (regNameEl.length) {
        rawName = regNameEl.text().replace(/\s+/g, " ").trim();
        regScope = regNameEl.parent().parent();
    } else {
        const regHeading = $("h2, h3, h4").filter((_, el) => /ipo\s*registrar/i.test($(el).text())).first();
        if (regHeading.length) {
            regScope = regHeading.parent();
            rawName = regScope.find("a").first().text().replace(/\s+/g, " ").trim();
        }
    }

    if (regScope && regScope.length) {
        rawUrl = (regScope.find("a.registrar-website").first().attr("href") || "").trim();
        if (!rawUrl) {
            regScope.find("a[href]").each((_, a) => {
                const href = ($(a).attr("href") || "").trim();
                if (/^https?:\/\//i.test(href) && !href.includes("chittorgarh.com")) {
                    rawUrl = href;
                    return false;
                }
            });
        }
        regScope.find("ul.registrar-info li").each((_, li) => {
            const $li = $(li);
            const txt = $li.text().replace(/\s+/g, " ").trim();
            if ($li.find(".fa-phone").length && !regMobile && txt && !/visit\s*website/i.test(txt)) {
                regMobile = txt;
            }
            if (($li.find(".fa-envelope").length || txt.includes("@")) && !regEmail && txt.includes("@")) {
                regEmail = txt;
            }
        });
    }

    if (!rawUrl) {
        $("a.registrar-website").each((_, a) => {
            const $a = $(a);
            const $card = $a.closest(".card").length ? $a.closest(".card") : $a.parent().parent().parent();
            const heading = $card.find("h2, h3, h4").first().text().replace(/\s+/g, " ").trim();
            if (!/^contact\s*details?$/i.test(heading)) {
                rawUrl = ($a.attr("href") || "").trim();
                return false;
            }
        });
    }

    if (!rawName && !rawUrl) return null;

    const matched = resolveMasterRegistrar(rawName, rawUrl);
    if (matched) {
        return {
            registrarId: matched.id,
            regName: matched.name,
            regWeb: matched.website,
            regMobile: regMobile || "",
            regEmail: regEmail || "",
            registrarUrl: matched.url,
            rawName,
            rawUrl
        };
    }

    return {
        registrarId: "",
        regName: rawName || "",
        regWeb: cleanRegistrarDomain(rawUrl),
        regMobile: regMobile || "",
        regEmail: regEmail || "",
        registrarUrl: rawUrl || "",
        rawName,
        rawUrl
    };
}

function extractChittorgarhCompanyContact($) {
    const heading = $("h2, h3, h4").filter((_, el) => /^contact\s*details?$/i.test($(el).text().replace(/\s+/g, " ").trim())).first();
    if (!heading.length) return null;

    const scope = heading.closest(".card").length ? heading.closest(".card") : heading.parent();
    if (!scope || !scope.length) return null;

    const name = scope.find("strong").first().text().replace(/\s+/g, " ").trim();
    const addrParts = [];
    scope.children("div").each((_, child) => {
        const $child = $(child);
        if ($child.find("strong").length && addrParts.length === 0) return;
        const innerDivs = $child.find("div");
        if (innerDivs.length > 0) {
            innerDivs.each((__, dEl) => {
                const line = $(dEl).text().replace(/\s+/g, " ").trim();
                if (line) addrParts.push(line);
            });
        } else {
            const line = $child.text().replace(/\s+/g, " ").trim();
            if (line) addrParts.push(line);
        }
    });
    const address = addrParts
        .join(" ")
        .replace(/\s*,\s*/g, ", ")
        .replace(/,\s*,+/g, ",")
        .replace(/\s+/g, " ")
        .replace(/^,\s*|\s*,\s*$/g, "")
        .trim();

    let phone = "";
    let email = "";
    let website = (scope.find("a.registrar-website").first().attr("href") || "").trim();

    scope.find("ul.registrar-info li").each((_, li) => {
        const $li = $(li);
        const txt = $li.text().replace(/\s+/g, " ").trim();
        if ($li.find(".fa-phone").length && !phone && txt && !/visit\s*website/i.test(txt)) {
            phone = txt;
        }
        if (($li.find(".fa-envelope").length || txt.includes("@")) && !email && txt.includes("@")) {
            email = txt;
        }
        if (!website && ($li.find(".fa-globe").length || $li.find("a[href]").length)) {
            const href = ($li.find("a[href]").first().attr("href") || "").trim();
            if (/^https?:\/\//i.test(href) && !href.includes("chittorgarh.com")) {
                website = href;
            }
        }
    });

    if (!website) {
        scope.find("a[href]").each((_, a) => {
            const href = ($(a).attr("href") || "").trim();
            if (/^https?:\/\//i.test(href) && !href.includes("chittorgarh.com")) {
                website = href;
                return false;
            }
        });
    }

    if (!name && !address && !phone && !email && !website) return null;
    return { name, address, phone, email, website };
}

function extractIdFromChittorgarh(url) {
    if (!url) return "";
    const match = url.match(/\/(\d+)\//);
    return match ? match[1] : "";
}

function getDetailUrl(key) {
    if (!key) return null;
    let clean = key.trim();
    if (clean.startsWith('http')) {
        clean = clean.replace('/ipo_subscription/', '/ipo/');
    } else {
        if (!clean.startsWith('/')) clean = '/' + clean;
        if (!clean.startsWith('/ipo/')) clean = '/ipo' + clean;
        clean = 'https://www.chittorgarh.com' + clean;
    }
    if (!clean.endsWith('/')) clean += '/';
    return clean;
}

function getSubscriptionUrl(key) {
    if (!key) return null;
    let clean = key.trim();
    if (clean.startsWith('http')) {
        clean = clean.replace('/ipo/', '/ipo_subscription/');
    } else {
        if (!clean.startsWith('/')) clean = '/' + clean;
        if (!clean.startsWith('/ipo_subscription/')) clean = '/ipo_subscription' + clean;
        clean = 'https://www.chittorgarh.com' + clean;
    }
    if (!clean.endsWith('/')) clean += '/';
    return clean;
}

const MONTH_NAME_MAP = {
    jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
    jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12
};

function formatUtcYmd(year, month, day) {
    if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return null;
    if (month < 1 || month > 12 || day < 1 || day > 31) return null;
    const dt = new Date(Date.UTC(year, month - 1, day));
    if (dt.getUTCFullYear() !== year || dt.getUTCMonth() !== month - 1 || dt.getUTCDate() !== day) return null;
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function resolveMonthNum(token) {
    if (!token) return null;
    const key = token.trim().slice(0, 3).toLowerCase();
    return MONTH_NAME_MAP[key] || null;
}

function parseSingleDate(str) {
    if (!str) return null;
    let clean = String(str)
        .replace(/(\d)[Tt]\b/g, '$1')
        .replace(/\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b[,\s]*/gi, '')
        .replace(/\b(\d{1,2})(?:st|nd|rd|th)\b/gi, '$1')
        .replace(/\s+/g, ' ')
        .trim();

    if (!clean || /^(?:tba|tbe|n\/?a|nil|-+)$/i.test(clean)) return null;

    // 1. YYYY-MM-DD or YYYY/MM/DD
    let m = clean.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})$/);
    if (m) return formatUtcYmd(parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10));

    // 2. DD-MM-YYYY or DD/MM/YYYY
    m = clean.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})$/);
    if (m) return formatUtcYmd(parseInt(m[3], 10), parseInt(m[2], 10), parseInt(m[1], 10));

    // 3. DD MMM YYYY (e.g. "17 Dec, 2026" or "17-Dec-2026")
    m = clean.match(/^(\d{1,2})[\s,-]+([A-Za-z]+)[\s,-]+(\d{4})$/);
    if (m) {
        const mon = resolveMonthNum(m[2]);
        if (mon) return formatUtcYmd(parseInt(m[3], 10), mon, parseInt(m[1], 10));
    }

    // 4. MMM DD, YYYY (e.g. "Dec 24, 2026")
    m = clean.match(/^([A-Za-z]+)[\s,-]+(\d{1,2})[\s,-]+(\d{4})$/);
    if (m) {
        const mon = resolveMonthNum(m[1]);
        if (mon) return formatUtcYmd(parseInt(m[3], 10), mon, parseInt(m[2], 10));
    }

    // 5. Fallback native Date parser (only if explicit 4-digit year is present)
    if (/\b20\d\d\b/.test(clean)) {
        const d = new Date(clean);
        if (!isNaN(d.getTime())) {
            const yyyy = d.getFullYear();
            const mm = String(d.getMonth() + 1).padStart(2, '0');
            const dd = String(d.getDate()).padStart(2, '0');
            return `${yyyy}-${mm}-${dd}`;
        }
    }
    return null;
}

function parseIpoDateRange(str) {
    if (!str) return { openDate: null, closeDate: null };
    const cleanedRange = String(str).replace(/\s+/g, ' ').trim();
    let parts = cleanedRange.split(/\s+to\s+|\s+[-–—]\s+/i);

    // Handle compact numeric/month ranges like "17-21 Dec, 2026"
    if (parts.length !== 2) {
        const compact = cleanedRange.match(/^(\d{1,2})\s*[-–—]\s*(\d{1,2}\s+[A-Za-z]+[,\s]+20\d\d)$/);
        if (compact) parts = [compact[1], compact[2]];
    }

    if (parts.length === 2) {
        let part1 = parts[0].replace(/\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b[,\s]*/gi, '').trim();
        let part2 = parts[1].replace(/\b(?:Mon(?:day)?|Tue(?:sday)?|Wed(?:nesday)?|Thu(?:rsday)?|Fri(?:day)?|Sat(?:urday)?|Sun(?:day)?)\b[,\s]*/gi, '').trim();

        const hasYear1 = /\b20\d\d\b/.test(part1);
        const yearMatch2 = part2.match(/\b(20\d\d)\b/);
        const year2 = yearMatch2 ? parseInt(yearMatch2[1], 10) : new Date().getFullYear();

        const monthMatch1 = part1.match(/\b([A-Za-z]{3,9})\b/);
        const monthMatch2 = part2.match(/\b([A-Za-z]{3,9})\b/);
        const month1 = monthMatch1 && resolveMonthNum(monthMatch1[1]) ? monthMatch1[1] : '';
        const month2 = monthMatch2 && resolveMonthNum(monthMatch2[1]) ? monthMatch2[1] : '';

        // Handle "Dec 17 to 21, 2026" where month appears only on part1
        if (!month2 && month1) {
            part2 = `${month1} ${part2}`;
        }

        // If part1 is just a day number (e.g. "17" in "17 to 21 Dec, 2026")
        if (/^\d{1,2}(?:st|nd|rd|th)?$/i.test(part1)) {
            if (!month2) return { openDate: null, closeDate: null };
            part1 = `${part1} ${month2} ${year2}`;
        } else if (!hasYear1) {
            part1 = `${part1} ${year2}`;
        }

        let openDate = parseSingleDate(part1);
        const closeDate = parseSingleDate(part2);

        // Fix year rollover when part1 omitted year (e.g. "29 Dec to 2 Jan, 2027" -> 2026-12-29)
        if (!hasYear1 && openDate && closeDate && openDate > closeDate) {
            const shiftedYear = `${year2 - 1}-${openDate.slice(5)}`;
            if (shiftedYear <= closeDate) openDate = shiftedYear;
        }

        return { openDate, closeDate };
    }
    return { openDate: null, closeDate: null };
}

function parseIssueSize(val) {
    if (!val) return null;
    let clean = val
        .replace(/\s+/g, ' ')
        .replace(/([^\s(])\(/g, '$1 (')
        .trim();
    if (!clean || clean === '-' || clean === '[.]' || clean.toLowerCase() === 'n/a') return null;
    if (clean.toLowerCase() === 'nil') return 'Nil';

    // Normalize corrupted replacement characters to ₹ (never corrupt numeric ",1" sequences like 2,23,24,120)
    clean = clean.replace(/\uFFFD/g, '₹');

    return clean;
}

function parseCrAmount(val) {
    return parseIssueSize(val);
}

async function get_Chittorgarh_subscription_data(key) {
    try {
        if (!key) return null;
        const id = extractIdFromChittorgarh(key);
        if (!id) return null;

        const subUrl = getSubscriptionUrl(key);

        const [res1, res2] = await Promise.all([
            axios.get(`https://www.chittorgarh.net/documents/subscription/${id}/subscriptions.html`, {
                validateStatus: () => true,
                headers: httpHeaders,
                timeout: 10000
            }),
            axios.get(subUrl, {
                validateStatus: () => true,
                headers: httpHeaders,
                timeout: 10000
            }),
        ]);

        let $ = cheerio.load(res1.data);
        let table = $("table").eq(0);
        if (table.length === 0 || table.html() === null) {
            $ = cheerio.load(res2.data, {});
            table = $("table").eq(1);
        }

        const results = {};

        table.find("tbody > tr").each((index, element) => {
            const children = cheerio.load(element);
            let curr = [];
            children("td").each((_, el) => {
                let data = children(el).text().trim();
                if (data === "[.]" || data === "-" || data === "") data = "";
                curr.push(data.replace(/,/g, "").trim());
            });
            curr = curr.map((val, i) => {
                if (i <= 0) return val;
                else if (val === "" || val === "-") return null;
                else return parseFloat(val);
            });

            if (curr.length >= 4 && curr[0]) {
                let catName = curr[0].replace(/[\s*]/g, "").toLowerCase();
                let mappedKey = "";

                if (catName.includes("qib")) {
                    mappedKey = "QIB";
                } else if (catName.includes("bnii") || (catName.includes("b-nii") || (catName.includes("10l") && catName.includes(">")) || (catName.includes("above") && catName.includes("10")))) {
                    mappedKey = "B-NII";
                } else if (catName.includes("snii") || catName.includes("s-nii") || catName.includes("<") || catName.includes("below") || catName.includes("2-10")) {
                    mappedKey = "S-NII";
                } else if ((catName.includes("nii") || catName.includes("non-institutional") || catName.includes("noninstitutional")) && !catName.includes("bnii") && !catName.includes("snii") && !catName.includes("b-nii") && !catName.includes("s-nii")) {
                    mappedKey = "NII";
                } else if (catName.includes("retail") || catName.includes("individual") || catName.includes("rii")) {
                    mappedKey = "Retail";
                } else if (catName.includes("employee") || catName === "emp") {
                    mappedKey = "Employee";
                } else if (catName.includes("shareholder") || catName.includes("shareholders")) {
                    mappedKey = "Shareholder";
                }

                if (mappedKey) {
                    results[mappedKey] = {
                        off: curr[2] || 0,
                        app: curr[3] || 0
                    };
                }
            }
        });

        return results;
    } catch (error) {
        console.error("Chittorgarh Subscription Scraping Error:", error.message);
        return null;
    }
}

async function get_Chittorgarh_details_data(key) {
    try {
        const detailUrl = getDetailUrl(key);
        if (!detailUrl) return null;

        const response = await axios.get(detailUrl, {
            headers: httpHeaders,
            validateStatus: () => true,
            timeout: 10000
        });

        if (response.status !== 200 || !response.data) return null;

        const $ = cheerio.load(response.data);

        // 1. Important Dates & Key Issue Details Scraping
        const dates = {};
        const issue = {};
        let hasExplicitPriceBand = false;
        let saleType = '';

        function applyChittorgarhFact(rawKey, rawVal, rawSub = '') {
            const k = (rawKey || '').toLowerCase().replace(/\s+/g, ' ').trim();
            const v = (rawVal || '').replace(/\s+/g, ' ').trim();
            const sub = (rawSub || '').replace(/\s+/g, ' ').trim();
            if (!k || !v) return;

            // Open / Close Date ranges
            if (['ipo date', 'issue date', 'ipo issue date', 'offer date', 'bidding date', 'bidding dates'].includes(k)) {
                const range = parseIpoDateRange(v);
                if (range.openDate && !dates.openDate) dates.openDate = range.openDate;
                if (range.closeDate && !dates.closeDate) dates.closeDate = range.closeDate;
            }

            if (['ipo open', 'ipo open date', 'ipo opens', 'issue open', 'issue open date', 'open date', 'opening date'].includes(k) && !dates.openDate) {
                const parsed = parseSingleDate(v);
                if (parsed) dates.openDate = parsed;
            }

            if (['ipo close', 'ipo close date', 'ipo closes', 'issue close', 'issue close date', 'close date', 'closing date'].includes(k) && !dates.closeDate) {
                const parsed = parseSingleDate(v);
                if (parsed) dates.closeDate = parsed;
            }

            // Listing Date / Listed on (exclude "listing at" exchange field)
            if ((k === 'listing date' || k.includes('listed on') || k === 'listing' || k.startsWith('listing (')) && !dates.listingDate) {
                const parsed = parseSingleDate(v);
                if (parsed) dates.listingDate = parsed;
            }

            // Basis of Allotment
            if ((k.includes('basis of allotment') || k.includes('allotment date') || k === 'allotment') && !dates.allotmentDate) {
                const parsed = parseSingleDate(v);
                if (parsed) dates.allotmentDate = parsed;
            }

            // Price Band / Fixed Issue Price (prefer full Price Band range over single Issue Price)
            const isPriceBandKey = (k === 'price band');
            const isIssuePriceKey = (k === 'issue price' || k === 'offer price');
            if ((isPriceBandKey && !hasExplicitPriceBand) || (isIssuePriceKey && !issue.priceBand)) {
                const nums = v.replace(/,/g, '').match(/\d+(?:\.\d+)?/g);
                if (nums && nums.length >= 2) {
                    issue.priceStart = nums[0];
                    issue.priceEnd = nums[nums.length - 1];
                    issue.cutOff = parseFloat(nums[nums.length - 1]);
                    issue.priceBand = `${nums[0]} to ${nums[nums.length - 1]}`;
                    if (isPriceBandKey) hasExplicitPriceBand = true;
                } else if (nums && nums.length === 1) {
                    issue.priceStart = nums[0];
                    issue.priceEnd = nums[0];
                    issue.cutOff = parseFloat(nums[0]);
                    issue.priceBand = nums[0];
                    if (isPriceBandKey) hasExplicitPriceBand = true;
                }
            }

            // Lot Size
            if ((k.includes('lot size') || k.includes('market lot') || k === 'lot') && !issue.lotRaw) {
                const cleanV = v.replace(/,/g, '').trim();
                const match = cleanV.match(/(\d+)\s*(?:equity\s*)?shares?/i) || cleanV.match(/\b(\d+)\b/);
                if (match) {
                    const parsedLot = parseInt(match[1], 10);
                    if (parsedLot > 0) {
                        issue.lotRaw = parsedLot;
                        issue.lotSize = `${parsedLot} Shares`;
                    }
                }
            }

            // Face Value
            if (k === 'face value' && !issue.faceValue) {
                issue.faceValue = v.replace(/\uFFFD/g, '₹').trim();
            }

            // Employee Discount
            if (k.includes('employee discount') && !issue.empDiscount) {
                issue.empDiscount = v.replace(/\uFFFD/g, '₹').trim();
            }

            // Sale Type (used for OFS Nil detection on fresh-only issues)
            if (k === 'sale type' && !saleType) {
                saleType = v.toLowerCase();
            }

            // Total Size (combine .ipo-stat__sub shares + Cr value when split across sub/value)
            if ((k.includes('total issue size') || k === 'issue size') && !issue.totalSize) {
                const subSharesMatch = sub.match(/([\d,]+\s*shares?)/i);
                const combinedVal = (subSharesMatch && /[₹]|Cr/i.test(v) && !/shares?/i.test(v))
                    ? `${subSharesMatch[1].replace(/\s+/g, ' ').trim()} (agg. up to ${v})`
                    : v;
                const amt = parseIssueSize(combinedVal);
                if (amt) issue.totalSize = amt;
            }

            // Fresh Issue
            if (k.includes('fresh issue') && !issue.freshIssue) {
                const amt = parseIssueSize(v);
                if (amt) issue.freshIssue = amt;
            }

            // OFS
            if (k.includes('offer for sale') && !issue.ofs) {
                const amt = parseIssueSize(v);
                if (amt) issue.ofs = amt;
            }

            // Listing At
            if (k === 'listing at' && !issue.listingAt) {
                issue.listingAt = v;
            }

            // BSE Script Code / NSE Symbol
            if (k.includes('bse script code') || k.includes('bse scrip code') || k.includes('nse symbol') || k === 'nse code' || k === 'bse code') {
                const parts = v.split('/').map(p => p.trim()).filter(Boolean);
                for (const p of parts) {
                    if (/^\d{6}$/.test(p) && !issue.bseCode) {
                        issue.bseCode = p;
                    } else if (/^[A-Z0-9&-]{2,20}$/i.test(p) && !['N/A', 'NIL', 'TBA', 'DESCRIPTION'].includes(p.toUpperCase()) && !issue.nseCode) {
                        issue.nseCode = p.toUpperCase();
                    }
                }
            }

            // ISIN
            if (k === 'isin' && !issue.isinCode) {
                const isinMatch = v.match(/\b(IN[A-Z0-9]{10})\b/i);
                if (isinMatch) issue.isinCode = isinMatch[1].toUpperCase();
            }
        }

        // 1A. Redesigned Chittorgarh Card Stats & Definition Lists (.ipo-facts)
        $('.ipo-facts .ipo-stat').each((_, el) => {
            const label = $(el).find('.ipo-stat__label').text();
            const val = $(el).find('.ipo-stat__value').text();
            const sub = $(el).find('.ipo-stat__sub').text();
            applyChittorgarhFact(label, val, sub);
        });

        $('.ipo-facts dl dt, dl.ipo-dl dt').each((_, dt) => {
            const label = $(dt).text();
            const val = $(dt).next('dd').text();
            applyChittorgarhFact(label, val);
        });

        // 1B. Redesigned Chittorgarh Timeline (#tentative-schedule / .ipo-tl__item)
        $('.ipo-tl__item').each((_, el) => {
            const itemKey = ($(el).attr('data-key') || '').toLowerCase().trim();
            const itemLabel = ($(el).find('.ipo-tl__label').text() || '').replace(/\s+/g, ' ').trim().toLowerCase();
            const timeEl = $(el).find('time').first();
            const dtAttr = (timeEl.attr('datetime') || '').trim();
            const dtText = (timeEl.text() || '').replace(/\s+/g, ' ').trim();
            const parsed = parseSingleDate(dtAttr) || parseSingleDate(dtText);
            if (!parsed) return;

            if ((itemKey === 'open' || itemLabel.includes('ipo open')) && !dates.openDate) {
                dates.openDate = parsed;
            } else if ((itemKey === 'close' || itemLabel.includes('ipo close')) && !dates.closeDate) {
                dates.closeDate = parsed;
            } else if ((itemKey === 'allotment' || itemLabel.includes('allotment')) && !dates.allotmentDate) {
                dates.allotmentDate = parsed;
            } else if ((itemKey === 'listing' || itemLabel.includes('listing') || itemLabel.includes('listed')) && !dates.listingDate) {
                dates.listingDate = parsed;
            }
        });

        // 1C. Legacy & Supplemental Table Scraping
        $('table').each((_, table) => {
            let priceDetailsCols = null;

            $(table).find('tr').each((_, tr) => {
                const cells = $(tr).find('th, td').map((_, c) => $(c).text().trim().replace(/\s+/g, ' ')).get();
                if (cells.length >= 2) {
                    const k = cells[0].toLowerCase();
                    applyChittorgarhFact(cells[0], cells[1]);

                    // Listing Day Price Details Table (BSE / NSE / BSE SME / NSE SME)
                    if (k === 'price details') {
                        priceDetailsCols = cells.slice(1).map(c => c.toUpperCase());
                    } else if (priceDetailsCols && k === 'open') {
                        priceDetailsCols.forEach((colName, idx) => {
                            const rawCell = (cells[idx + 1] || '').replace(/,/g, '');
                            const num = parseFloat(rawCell.replace(/[^0-9.]/g, ''));
                            if (!isNaN(num) && num > 0) {
                                if (colName.includes('BSE') && !issue.listingPriceBse) {
                                    issue.listingPriceBse = num;
                                }
                                if (colName.includes('NSE') && !issue.listingPriceNse) {
                                    issue.listingPriceNse = num;
                                }
                            }
                        });
                    }
                }
            });
        });

        if (!issue.ofs && /fresh\s+capital\s+only/i.test(saleType)) {
            issue.ofs = 'Nil';
        }

        // Fallback ISIN scan across page text if row label differed
        if (!issue.isinCode && typeof response.data === 'string') {
            const fallbackIsin = response.data.match(/\bINE[A-Z0-9]{9}\b/);
            if (fallbackIsin) issue.isinCode = fallbackIsin[0].toUpperCase();
        }

        // Basis of Allotment date from FAQ or text
        $('p, div, td').each((_, el) => {
            const text = $(el).text().trim().replace(/\s+/g, ' ');
            if (text.includes('Basis of Allotment') && text.includes('done on') && !dates.allotmentDate) {
                const match = text.match(/done on\s+([A-Za-z]+,\s+[A-Za-z]+\s+\d{1,2},\s+\d{4}|[A-Za-z]+\s+\d{1,2},\s+\d{4})/i);
                if (match) {
                    const parsed = parseSingleDate(match[1]);
                    if (parsed) dates.allotmentDate = parsed;
                }
            }
        });

        // Fallback: Extract Open / Close / Listing Dates from Chittorgarh timeline or overview text
        if (!dates.openDate || !dates.closeDate || !dates.listingDate) {
            const bodyText = $('body').text().replace(/\s+/g, ' ');
            const dateTokenPattern = '(?:(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)[a-z]*[,\\s]+)?(?:[A-Za-z]{3,9}\\s+\\d{1,2}|\\d{1,2}\\s+[A-Za-z]{3,9})[,\\s]+20\\d\\d';

            if (!dates.openDate || !dates.closeDate) {
                const narRe = new RegExp(`opens?(?:\\s+for\\s+subscription)?\\s+on\\s+(${dateTokenPattern})[\\s\\S]{0,60}?closes?\\s+on\\s+(${dateTokenPattern})`, 'i');
                const narMatch = bodyText.match(narRe);
                if (narMatch) {
                    if (!dates.openDate) dates.openDate = parseSingleDate(narMatch[1]);
                    if (!dates.closeDate) dates.closeDate = parseSingleDate(narMatch[2]);
                }
            }

            if (!dates.listingDate) {
                const listRe = new RegExp(`(?:listing date(?:\\s+fixed)?\\s+as|will list[^.]*?on)\\s+(${dateTokenPattern})`, 'i');
                const lm = bodyText.match(listRe);
                if (lm) dates.listingDate = parseSingleDate(lm[1]);
            }

            if (!dates.openDate) {
                const openRe = new RegExp(`IPO\\s*Open(?:s|\\s*Date)?\\s*:?\\s*(${dateTokenPattern})`, 'i');
                const m = bodyText.match(openRe);
                if (m) dates.openDate = parseSingleDate(m[1]);
            }

            if (!dates.closeDate) {
                const closeRe = new RegExp(`IPO\\s*Close(?:s|\\s*Date)?\\s*:?\\s*(${dateTokenPattern})`, 'i');
                const m = bodyText.match(closeRe);
                if (m) dates.closeDate = parseSingleDate(m[1]);
            }

            if (!dates.openDate || !dates.closeDate) {
                const headerRangeRe = new RegExp(`(${dateTokenPattern})\\s*(?:to|[-–—])\\s*(${dateTokenPattern})`, 'i');
                const hm = bodyText.match(headerRangeRe);
                if (hm) {
                    if (!dates.openDate) dates.openDate = parseSingleDate(hm[1]);
                    if (!dates.closeDate) dates.closeDate = parseSingleDate(hm[2]);
                }
            }
        }

        // If allotment date is still missing but close date exists
        if (!dates.allotmentDate && dates.closeDate) {
            const close = new Date(`${dates.closeDate}T00:00:00Z`);
            if (!isNaN(close.getTime())) {
                close.setUTCDate(close.getUTCDate() + 1);
                dates.allotmentDate = close.toISOString().slice(0, 10);
            }
        }

        // 2. Financial Information Table Scraping
        let bestFinCandidate = null;

        $('table').each((_, table) => {
            const tableText = $(table).text().toLowerCase();
            if (tableText.includes('period ended') && (tableText.includes('asset') || tableText.includes('income') || tableText.includes('revenue') || tableText.includes('profit'))) {
                let tHeader = null;
                let tAsset = null;
                let tRev = null;
                let tExp = null;
                let tPrf = null;

                $(table).find('tr').each((_, tr) => {
                    const cells = $(tr).find('th, td').map((_, c) => $(c).text().trim().replace(/\s+/g, ' ')).get();
                    if (cells.length > 1) {
                        const label = cells[0].toLowerCase();
                        if (label.includes('period ended')) {
                            if (!tHeader) tHeader = cells;
                        } else if (label.includes('asset')) {
                            if (!tAsset) tAsset = cells;
                        } else if (label.includes('total income') || label.includes('total revenue') || (label.includes('revenue') && !label.includes('from operations'))) {
                            if (!tRev) tRev = cells;
                        } else if (label.includes('total expense') || label.includes('expense')) {
                            if (!tExp) tExp = cells;
                        } else if (label.includes('profit after tax') || label.includes('pat') || label.includes('net profit')) {
                            if (!tPrf) tPrf = cells;
                        }
                    }
                });

                if (tHeader && (tAsset || tRev || tPrf)) {
                    const periodCount = tHeader.length - 1;
                    if (!bestFinCandidate || periodCount > bestFinCandidate.periodCount) {
                        bestFinCandidate = {
                            tHeader,
                            tAsset,
                            tRev,
                            tExp,
                            tPrf,
                            periodCount
                        };
                    }
                }
            }
        });

        let headerRow = bestFinCandidate ? bestFinCandidate.tHeader : null;
        let assetRow = bestFinCandidate ? bestFinCandidate.tAsset : null;
        let revRow = bestFinCandidate ? bestFinCandidate.tRev : null;
        let expRow = bestFinCandidate ? bestFinCandidate.tExp : null;
        let prfRow = bestFinCandidate ? bestFinCandidate.tPrf : null;

        let fin = null;
        if (headerRow) {
            const periods = [];
            for (let i = 1; i < headerRow.length; i++) {
                const periodName = headerRow[i];
                if (!periodName) continue;
                periods.push({
                    rawPeriod: periodName,
                    ast: (assetRow && assetRow[i]) ? assetRow[i] : '-',
                    rev: (revRow && revRow[i]) ? revRow[i] : '-',
                    exp: (expRow && expRow[i]) ? expRow[i] : '-',
                    prf: (prfRow && prfRow[i]) ? prfRow[i] : '-'
                });
            }

            fin = {
                fy24: { yr: "FY-2024", ast: "-", rev: "-", exp: "-", prf: "-" },
                fy25: { yr: "FY-2025", ast: "-", rev: "-", exp: "-", prf: "-" },
                fy26: { yr: "FY-2026", ast: "-", rev: "-", exp: "-", prf: "-" },
                jun26: { yr: "30 Jun 2026", ast: "-", rev: "-", exp: "-", prf: "-" }
            };

            periods.forEach(p => {
                const text = p.rawPeriod;
                if ((text.includes('2024') && (text.includes('Mar') || text.includes('FY24'))) || text.includes('31 Mar 2024')) {
                    fin.fy24 = { yr: "FY-2024", ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                } else if ((text.includes('2025') && (text.includes('Mar') || text.includes('FY25'))) || text.includes('31 Mar 2025')) {
                    fin.fy25 = { yr: "FY-2025", ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                } else if ((text.includes('2026') && (text.includes('Mar') || text.includes('FY26'))) || text.includes('31 Mar 2026')) {
                    fin.fy26 = { yr: "FY-2026", ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                } else if (text.toLowerCase().includes('jun') || text.toLowerCase().includes('sep') || text.toLowerCase().includes('dec') || text.toLowerCase().includes('q1') || text.toLowerCase().includes('q2')) {
                    fin.jun26 = { yr: p.rawPeriod, ast: p.ast, rev: p.rev, exp: p.exp, prf: p.prf };
                }
            });

            // If fy26 wasn't filled by Mar 2026, fallback to any non-stub 2026 period
            if (fin.fy26.ast === '-') {
                const p26 = periods.find(p => p.rawPeriod.includes('2026') && !p.rawPeriod.toLowerCase().includes('jun') && !p.rawPeriod.toLowerCase().includes('sep'));
                if (p26) {
                    fin.fy26 = { yr: "FY-2026", ast: p26.ast, rev: p26.rev, exp: p26.exp, prf: p26.prf };
                }
            }

            // If jun26 wasn't filled, check if the first period in the table is a latest stub period
            if (fin.jun26.ast === '-' && periods.length > 0) {
                const pFirst = periods[0];
                if (pFirst.rawPeriod.toLowerCase().includes('jun') || pFirst.rawPeriod.includes('30 Jun')) {
                    fin.jun26 = { yr: pFirst.rawPeriod, ast: pFirst.ast, rev: pFirst.rev, exp: pFirst.exp, prf: pFirst.prf };
                }
            }
        }

        // 3. Application Lot Size Table Scraping
        let lotRows = [];
        $('table').each((_, table) => {
            const text = $(table).text();
            if (text.includes('Retail (Min)') || (text.includes('Application') && text.includes('Lots') && text.includes('Shares'))) {
                $(table).find('tr').each((_, tr) => {
                    const cells = $(tr).find('td').map((_, td) => $(td).text().trim()).get();
                    if (cells.length >= 2) {
                        const appName = cells[0];
                        const lotNum = parseInt(cells[1].replace(/,/g, ''));
                        const sharesNum = cells[2] ? parseInt(cells[2].replace(/,/g, '').replace(/[^0-9]/g, '')) : 0;
                        if (appName && !isNaN(lotNum) && lotNum > 0) {
                            lotRows.push({ app: appName, lot: lotNum, shares: sharesNum });
                        }
                    }
                });
            }
        });

        // Fallback lotRaw from lotRows if missing in details table
        if (!issue.lotRaw && lotRows.length > 0) {
            const retailRow = lotRows.find(r => {
                const n = r.app.toLowerCase();
                return (n.includes('retail') || n.includes('individual') || n.includes('rii') || n.includes('(ind)')) && (n.includes('min') || !n.includes('max'));
            });
            if (retailRow && retailRow.lot > 0 && retailRow.shares > 0) {
                const perLot = Math.round(retailRow.shares / retailRow.lot);
                issue.lotRaw = perLot;
                issue.lotSize = `${perLot} Shares`;
            }
        }

        let customLots = null;
        if (lotRows.length > 0) {
            let retailLot = 1;
            let shniLot = 14;
            let bhniLot = 68;

            lotRows.forEach(r => {
                const n = r.app.toLowerCase();
                if ((n.includes('retail') || n.includes('individual') || n.includes('rii') || n.includes('(ind)')) && (n.includes('min') || !n.includes('max'))) {
                    retailLot = r.lot;
                } else if ((n.includes('small') || n.includes('s-hni') || n.includes('s-nii')) && (n.includes('min') || !n.includes('max'))) {
                    shniLot = r.lot;
                } else if (n.includes('big') || n.includes('b-hni') || n.includes('b-nii')) {
                    bhniLot = r.lot;
                }
            });

            customLots = [
                { app: "Retail Min", lot: retailLot },
                { app: "Small HNI", lot: shniLot },
                { app: "Big HNI", lot: bhniLot }
            ];
        }

        // 4. Valuation Ratios & KPI Scraping
        let val = {};
        $('table').each((_, table) => {
            $(table).find('tr').each((_, tr) => {
                const cells = $(tr).find('th, td').map((_, c) => $(c).text().trim().replace(/\s+/g, ' ')).get();
                if (cells.length >= 2) {
                    const label = cells[0].toLowerCase();
                    if (label.includes('ronw') && !val.ronw) {
                        val.ronw = cells[cells.length - 1] || cells[1];
                    } else if (label.includes('pat margin') && !val.patMargin) {
                        val.patMargin = cells[cells.length - 1] || cells[1];
                    } else if (label.includes('ebitda margin') && !val.ebitdaMargin) {
                        val.ebitdaMargin = cells[cells.length - 1] || cells[1];
                    } else if (label.includes('nav') && !val.nav) {
                        val.nav = cells[cells.length - 1] || cells[1];
                    } else if (label.includes('eps') && !val.eps) {
                        val.eps = cells[cells.length - 1] || cells[1];
                    } else if (label.includes('p/e') && !val.pe) {
                        val.pe = cells[cells.length - 1] || cells[1];
                    }
                }
            });
        });

        // 5. Reservation Quota Scraping (QIB, NII, Retail)
        let qibObj = null;
        let niiObj = null;
        let retailObj = null;

        $('table').each((_, table) => {
            let isReservationTable = false;
            let netIssueColIdx = -1;
            let totalIssueColIdx = -1;
            let sharesColIdx = -1;

            $(table).find('tr').each((_, tr) => {
                const cells = $(tr).find('th, td').map((_, c) => $(c).text().trim().replace(/\s+/g, ' ')).get();
                if (cells.length >= 2) {
                    const rowStr = cells.join(' ').toLowerCase();
                    if (rowStr.includes('investor category') || rowStr.includes('issue reservation')) {
                        isReservationTable = true;
                        cells.forEach((c, idx) => {
                            const low = c.toLowerCase();
                            if (low === 'shares' || low.includes('shares')) {
                                if (sharesColIdx === -1) sharesColIdx = idx;
                            } else if (low.includes('% of net issue') || low.includes('net issue') || low.includes('net offer')) {
                                netIssueColIdx = idx;
                            } else if (low.includes('% of total issue') || low.includes('total issue') || low.includes('% of issue') || low.includes('% of offer')) {
                                totalIssueColIdx = idx;
                            }
                        });
                    }
                }
            });

            if (isReservationTable) {
                $(table).find('tr').each((_, tr) => {
                    const cells = $(tr).find('th, td').map((_, c) => $(c).text().trim().replace(/\s+/g, ' ')).get();
                    if (cells.length >= 2) {
                        const firstCell = cells[0].trim();
                        const catName = firstCell.toLowerCase();
                        const isSubRow = /^[\-\u2010-\u2015\u2212•]/.test(firstCell) ||
                            catName.includes('anchor') ||
                            catName.includes('bnii') ||
                            catName.includes('snii') ||
                            catName.includes('market maker') ||
                            catName.includes('employee') ||
                            catName.includes('shareholder');

                        const extractPctAndShares = (rowCells) => {
                            let pct = null;
                            let shares = null;
                            if (sharesColIdx !== -1 && rowCells[sharesColIdx]) {
                                const clean = rowCells[sharesColIdx].replace(/,/g, '').trim();
                                if (/^\d+$/.test(clean) && parseInt(clean) > 0) {
                                    shares = parseInt(clean).toLocaleString('en-IN');
                                }
                            }
                            if (netIssueColIdx !== -1 && rowCells[netIssueColIdx]) {
                                const m = rowCells[netIssueColIdx].match(/(\d+(?:\.\d+)?)\s*%/);
                                if (m) pct = m[1] + '%';
                            }
                            if (!pct && totalIssueColIdx !== -1 && rowCells[totalIssueColIdx]) {
                                const m = rowCells[totalIssueColIdx].match(/(\d+(?:\.\d+)?)\s*%/);
                                if (m) pct = m[1] + '%';
                            }
                            if (!pct) {
                                for (let i = rowCells.length - 1; i >= 1; i--) {
                                    const m = rowCells[i].match(/(\d+(?:\.\d+)?)\s*%/);
                                    if (m) { pct = m[1] + '%'; break; }
                                }
                            }
                            return { pct, shares };
                        };

                        if (!isSubRow) {
                            if (catName === 'qib' || catName.startsWith('qib ') || catName.startsWith('qib(') || catName.includes('qualified institutional')) {
                                if (!qibObj) qibObj = extractPctAndShares(cells);
                            } else if (catName.startsWith('nii') || catName.includes('non-institutional') || catName.includes('non institutional') || catName.startsWith('hni')) {
                                if (!niiObj) niiObj = extractPctAndShares(cells);
                            } else if (catName.startsWith('retail') || catName.startsWith('rii') || catName.includes('individual investor')) {
                                if (!retailObj) retailObj = extractPctAndShares(cells);
                            }
                        }
                    }
                });
            }
        });

        // Strategy 2 fallback: Explanatory paragraph scan
        if (!qibObj?.pct || !niiObj?.pct || !retailObj?.pct) {
            $('p, div').each((_, el) => {
                const text = $(el).text().trim().replace(/\s+/g, ' ');
                if (text.includes('Of the Net offer') || (text.includes('allocated to') && (text.includes('QIB') || text.includes('NII') || text.includes('RII')))) {
                    if (!qibObj?.pct) {
                        const m = text.match(/([\d,]+)?\s*\(?(\d+(?:\.\d+)?)\s*%\)?\s*(?:are\s+)?allocated to QIB/i) || text.match(/QIB[^\d]*\(?\s*(\d+(?:\.\d+)?)\s*%/i);
                        if (m) {
                            const shares = m[1] && /^\d[\d,]*$/.test(m[1].trim()) ? m[1].trim() : (qibObj?.shares || null);
                            const pct = (m[2] || m[1]) + '%';
                            qibObj = { ...(qibObj || {}), pct, ...(shares ? { shares } : {}) };
                        }
                    }
                    if (!niiObj?.pct) {
                        const m = text.match(/([\d,]+)?\s*\(?(\d+(?:\.\d+)?)\s*%\)?\s*(?:are\s+)?allocated to NII/i) || text.match(/NII[^\d]*\(?\s*(\d+(?:\.\d+)?)\s*%/i);
                        if (m) {
                            const shares = m[1] && /^\d[\d,]*$/.test(m[1].trim()) ? m[1].trim() : (niiObj?.shares || null);
                            const pct = (m[2] || m[1]) + '%';
                            niiObj = { ...(niiObj || {}), pct, ...(shares ? { shares } : {}) };
                        }
                    }
                    if (!retailObj?.pct) {
                        const m = text.match(/([\d,]+)?\s*\(?(\d+(?:\.\d+)?)\s*%\)?\s*(?:are\s+)?allocated to (?:RII|Retail)/i) || text.match(/(?:Retail|RII)[^\d]*\(?\s*(\d+(?:\.\d+)?)\s*%/i);
                        if (m) {
                            const shares = m[1] && /^\d[\d,]*$/.test(m[1].trim()) ? m[1].trim() : (retailObj?.shares || null);
                            const pct = (m[2] || m[1]) + '%';
                            retailObj = { ...(retailObj || {}), pct, ...(shares ? { shares } : {}) };
                        }
                    }
                }
            });
        }

        let reservation = null;
        if (qibObj?.pct || niiObj?.pct || retailObj?.pct) {
            reservation = [
                { category: "QIB", percentage: qibObj?.pct || "0%", ...(qibObj?.shares ? { shares: qibObj.shares } : {}) },
                { category: "NII (HNI)", percentage: niiObj?.pct || "0%", ...(niiObj?.shares ? { shares: niiObj.shares } : {}) },
                { category: "Retail", percentage: retailObj?.pct || "0%", ...(retailObj?.shares ? { shares: retailObj.shares } : {}) }
            ];
        }

        const h1Text = ($('h1').first().text() || '').trim();
        let detectedName = '';
        if (h1Text) {
            detectedName = h1Text.replace(/IPO\s*(Details|Review|Dates|Allotment|GMP|Price).*/i, 'IPO Details').trim();
            if (detectedName && !detectedName.toLowerCase().includes('ipo')) detectedName += ' IPO Details';
        }
        const detectedType = (/SME/i.test(issue.listingAt || '') || /\bSME\s+IPO\b/i.test(h1Text) || /\/ipo\/[^/]*sme[^/]*\//i.test(detailUrl))
            ? 'SME'
            : 'Mainboard';

        const registrar = extractChittorgarhRegistrar($);
        const companyContact = extractChittorgarhCompanyContact($);

        return {
            name: detectedName || null,
            type: detectedType,
            dates: Object.keys(dates).length > 0 ? dates : null,
            issue: Object.keys(issue).length > 0 ? issue : null,
            fin,
            customLots,
            valuation: Object.keys(val).length > 0 ? val : null,
            reservation,
            registrar,
            companyContact
        };
    } catch (err) {
        console.error("Chittorgarh Detail Scraping Error:", err.message);
        return null;
    }
}

function normalizeMarketName(str) {
    return (str || '')
        .toLowerCase()
        .replace(/\b(ipo|details|limited|ltd\.?|private|pvt\.?|india)\b/g, ' ')
        .replace(/[^a-z0-9]/g, '');
}

function cleanIpoNameForSearch(str) {
    return (str || '')
        .replace(/\b(ipo|details|limited|ltd\.?|private|pvt\.?)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

async function queryMoneycontrolSuggest(q) {
    if (!q) return [];
    try {
        const res = await axios.get(`https://www.moneycontrol.com/mccode/common/autosuggestion_solr.php?classic=true&query=${encodeURIComponent(q)}&type=1&format=json`, {
            headers: httpHeaders,
            timeout: 8000,
            validateStatus: () => true
        });
        const list = Array.isArray(res.data) ? res.data : [];
        return list.filter(x => x && x.sc_id && x.sc_id !== '0');
    } catch {
        return [];
    }
}

async function resolveMoneycontrolStockId({ isinCode, nseCode, bseCode, name }) {
    // 1. Highest reliability: unique ISIN
    if (isinCode) {
        const hits = await queryMoneycontrolSuggest(isinCode);
        if (hits.length > 0) {
            const exactIsin = hits.find(h => (h.pdt_dis_nm || '').toUpperCase().includes(isinCode.toUpperCase()));
            return (exactIsin || hits[0]).sc_id;
        }
    }

    // 2. NSE Symbol match
    if (nseCode) {
        const hits = await queryMoneycontrolSuggest(nseCode);
        const targetNse = nseCode.toUpperCase();
        const exactNse = hits.find(h => (h.pdt_dis_nm || '').toUpperCase().includes(targetNse));
        if (exactNse) return exactNse.sc_id;
    }

    // 3. BSE Script Code match
    if (bseCode) {
        const hits = await queryMoneycontrolSuggest(bseCode);
        const exactBse = hits.find(h => (h.pdt_dis_nm || '').includes(bseCode));
        if (exactBse) return exactBse.sc_id;
    }

    // 4. Fallback: exact normalized company name only (avoids wrong partial matches)
    const cleaned = cleanIpoNameForSearch(name);
    const targetNorm = normalizeMarketName(name);
    if (cleaned && targetNorm) {
        const hits = await queryMoneycontrolSuggest(cleaned);
        const exactName = hits.find(h => normalizeMarketName(h.stock_name || h.name) === targetNorm);
        if (exactName) return exactName.sc_id;
    }

    return null;
}

function isValidExchangeFeed(resData, expectedIsin, expectedCode, codeField) {
    if (!resData || String(resData.code) !== '200' || !resData.data) return false;
    const d = resData.data;
    const price = parseFloat(d.pricecurrent);
    if (isNaN(price) || price <= 0) return false;
    if (expectedIsin && d.isinid && d.isinid.toUpperCase() !== expectedIsin.toUpperCase()) {
        return false;
    }
    if (expectedCode && d[codeField] && String(d[codeField]).toUpperCase() !== String(expectedCode).toUpperCase()) {
        return false;
    }
    return true;
}

async function fetchMoneycontrolExchangeFeeds(scId, expectedIsin, listingAtStr, bseCode, nseCode) {
    if (!scId) return { nse: null, bse: null };
    const exUpper = (listingAtStr || 'BSE, NSE').toUpperCase();
    const allowBse = exUpper.includes('BSE') || !!bseCode;
    const allowNse = exUpper.includes('NSE') || !!nseCode;

    const reqs = [];
    reqs.push(allowNse
        ? axios.get(`https://priceapi.moneycontrol.com/pricefeed/nse/equitycash/${encodeURIComponent(scId)}`, {
            headers: httpHeaders, timeout: 8000, validateStatus: () => true
        }).catch(() => null)
        : Promise.resolve(null));
    reqs.push(allowBse
        ? axios.get(`https://priceapi.moneycontrol.com/pricefeed/bse/equitycash/${encodeURIComponent(scId)}`, {
            headers: httpHeaders, timeout: 8000, validateStatus: () => true
        }).catch(() => null)
        : Promise.resolve(null));

    const [nseRes, bseRes] = await Promise.all(reqs);
    const nseData = nseRes && isValidExchangeFeed(nseRes.data, expectedIsin, nseCode, 'NSEID') ? nseRes.data.data : null;
    const bseData = bseRes && isValidExchangeFeed(bseRes.data, expectedIsin, bseCode, 'BSEID') ? bseRes.data.data : null;
    return { nse: nseData, bse: bseData };
}

function applyExchangeFeedMeta(ipo, feedData, codeProp, feedCodeKey, listPriceProp, effectiveListingDate) {
    if (!feedData) return false;
    let changed = false;
    const exCode = feedData[feedCodeKey] ? String(feedData[feedCodeKey]).toUpperCase() : '';
    if (!ipo[codeProp] && exCode) {
        ipo[codeProp] = exCode;
        changed = true;
    }
    if (!ipo.isinCode && feedData.isinid) {
        ipo.isinCode = String(feedData.isinid).toUpperCase();
        changed = true;
    }
    if (!ipo[listPriceProp]) {
        const lastUpdDate = String(feedData.lastupd || '').slice(0, 10);
        const opn = parseFloat(feedData.OPN);
        const isDay1 = (lastUpdDate && effectiveListingDate && lastUpdDate === effectiveListingDate) ||
            !feedData.PREVDATE ||
            (feedData.clMaxDt && lastUpdDate && feedData.clMaxDt === lastUpdDate);
        if (isDay1 && !isNaN(opn) && opn > 0) {
            ipo[listPriceProp] = opn;
            changed = true;
        }
    }
    return changed;
}

/** Auto-resolves exchange codes, ISIN, Moneycontrol sc_id, and listing prices for an IPO. */
async function enrichIpoMarketData(ipo, detailData, istTodayStr) {
    if (ipo.manualListingInfo) return false;
    let marketUpdated = false;
    const chIssue = (detailData && detailData.issue) ? detailData.issue : {};
    const chListDate = (detailData && detailData.dates && detailData.dates.listingDate) ? detailData.dates.listingDate : '';
    const effectiveListingDate = chListDate || ipo.listingDate || '';

    for (const field of ['bseCode', 'nseCode', 'isinCode', 'listingPriceBse', 'listingPriceNse']) {
        if (chIssue[field] && ipo[field] !== chIssue[field]) {
            ipo[field] = chIssue[field];
            marketUpdated = true;
        }
    }

    if (!ipo.mcScId && (ipo.isinCode || ipo.nseCode || ipo.bseCode || (effectiveListingDate && effectiveListingDate <= istTodayStr))) {
        const resolvedScId = await resolveMoneycontrolStockId({
            isinCode: ipo.isinCode,
            nseCode: ipo.nseCode,
            bseCode: ipo.bseCode,
            name: ipo.name
        });
        if (resolvedScId) {
            ipo.mcScId = resolvedScId;
            marketUpdated = true;
        }
    }

    const shouldProbeFeeds = ipo.mcScId && (
        !effectiveListingDate ||
        effectiveListingDate <= istTodayStr ||
        ipo.listingPriceBse ||
        ipo.listingPriceNse
    );
    if (shouldProbeFeeds && (!ipo.bseCode || !ipo.nseCode || !ipo.listingPriceBse || !ipo.listingPriceNse)) {
        const effectiveListingAt = chIssue.listingAt || ipo.listingAt;
        const feeds = await fetchMoneycontrolExchangeFeeds(ipo.mcScId, ipo.isinCode, effectiveListingAt, ipo.bseCode, ipo.nseCode);
        if (applyExchangeFeedMeta(ipo, feeds.nse, 'nseCode', 'NSEID', 'listingPriceNse', effectiveListingDate)) marketUpdated = true;
        if (applyExchangeFeedMeta(ipo, feeds.bse, 'bseCode', 'BSEID', 'listingPriceBse', effectiveListingDate)) marketUpdated = true;
    }

    if (marketUpdated) {
        console.log(`  ✓ Synced Market Data for ${ipo.name}: ISIN=${ipo.isinCode || '-'}, BSE=${ipo.bseCode || '-'}(List:${ipo.listingPriceBse ?? '-'}), NSE=${ipo.nseCode || '-'}(List:${ipo.listingPriceNse ?? '-'}), MC=${ipo.mcScId || '-'}`);
    }
    return marketUpdated;
}

function isIpoHistoricalComplete(ipo, istTodayStr) {
    if (!ipo || !ipo.listingDate || ipo.listingDate === 'N/A') return false;
    const listMs = new Date(ipo.listingDate).getTime();
    const todayMs = new Date(istTodayStr).getTime();
    if (isNaN(listMs) || isNaN(todayMs)) return false;
    const daysSinceListing = (todayMs - listMs) / (1000 * 60 * 60 * 24);
    if (daysSinceListing <= 7) return false;

    const hasDates = Boolean(ipo.openDate && ipo.closeDate && ipo.openDate !== 'N/A');
    const hasPrice = Boolean(ipo.priceBand && ipo.priceBand !== '₹-' && ipo.lotRaw > 0);
    const hasFin = Boolean(ipo.fin && Object.values(ipo.fin).some(f => f && f.ast && f.ast !== '-'));
    const hasCodes = Boolean(ipo.isinCode || ipo.bseCode || ipo.nseCode);
    const hasListingPx = Boolean(ipo.listingPriceBse || ipo.listingPriceNse);
    return hasDates && hasPrice && hasFin && hasCodes && hasListingPx;
}

function applyLiveSubscriptionToIpo(ipo, liveData) {
    if (!ipo || !liveData) return false;
    if (!Array.isArray(ipo.subShares)) ipo.subShares = [];
    const standardCats = ["QIB", "NII", "B-NII(₹10L+)", "S-NII(₹2-10L)", "Retail", "Employee", "Shareholder"];
    standardCats.forEach(catName => {
        if (!ipo.subShares.some(r => r.cat === catName)) {
            ipo.subShares.push({ cat: catName, off: 0, app: 0 });
        }
    });

    ipo.subShares.forEach(row => {
        if (row.cat === "QIB" && liveData['QIB']) {
            row.off = liveData['QIB'].off;
            row.app = liveData['QIB'].app;
        } else if (row.cat === "NII" && liveData['NII']) {
            row.off = liveData['NII'].off;
            row.app = liveData['NII'].app;
        } else if (row.cat === "B-NII(₹10L+)") {
            row.off = liveData['B-NII'] ? liveData['B-NII'].off : 0;
            row.app = liveData['B-NII'] ? liveData['B-NII'].app : 0;
        } else if (row.cat === "S-NII(₹2-10L)") {
            row.off = liveData['S-NII'] ? liveData['S-NII'].off : 0;
            row.app = liveData['S-NII'] ? liveData['S-NII'].app : 0;
        } else if (row.cat === "Retail" && liveData['Retail']) {
            row.off = liveData['Retail'].off;
            row.app = liveData['Retail'].app;
        } else if (row.cat === "Employee") {
            row.off = liveData['Employee'] ? liveData['Employee'].off : 0;
            row.app = liveData['Employee'] ? liveData['Employee'].app : 0;
        } else if (row.cat === "Shareholder") {
            row.off = liveData['Shareholder'] ? liveData['Shareholder'].off : 0;
            row.app = liveData['Shareholder'] ? liveData['Shareholder'].app : 0;
        }
    });
    return true;
}

async function syncSingleIpoRecord(ipo, istTodayStr) {
    if (!ipo) return false;
    if (ipo.manualLockAll) {
        console.log(`\n🔒 Skipping ${ipo.name} - Entire IPO is manually locked.`);
        return false;
    }

    let updated = false;
    let detailData = null;

    if (ipo.chittorgarhKey) {
        console.log(`\n📡 Checking live data for IPO: ${ipo.name} (${ipo.chittorgarhKey})...`);

        // 1. Live Subscription Data + Details in parallel for speed
        const [liveData, fetchedDetails] = await Promise.all([
            !ipo.manualSub ? get_Chittorgarh_subscription_data(ipo.chittorgarhKey) : Promise.resolve(null),
            get_Chittorgarh_details_data(ipo.chittorgarhKey)
        ]);
        detailData = fetchedDetails;

        if (!ipo.manualSub && liveData) {
            applyLiveSubscriptionToIpo(ipo, liveData);
            updated = true;
            console.log(`  ✓ Updated subscription data for ${ipo.name}`);
        } else if (ipo.manualSub) {
            console.log(`  🔒 Subscription is manually locked for ${ipo.name} (Kept custom data)`);
        }

        // 2. Dates, Issue Info, Financials, Lot Sizes & Valuation Ratios
        if (detailData) {
            if (!ipo.manualBasicInfo) {
                if (detailData.name && (!ipo.name || ipo.name === 'New IPO' || /\btest\b/i.test(ipo.name))) {
                    ipo.name = detailData.name;
                    updated = true;
                }
                if (!ipo.manualIssueInfo && detailData.type && (!ipo.type || (ipo.type === 'Mainboard' && detailData.type === 'SME'))) {
                    ipo.type = detailData.type;
                    updated = true;
                }
            } else {
                console.log(`  🔒 Basic Company Info manually locked for ${ipo.name} (Kept custom data)`);
            }

            // DATES AUTO-SYNC
            if (!ipo.manualDates && detailData.dates) {
                let dateUpdated = false;
                if (detailData.dates.openDate && ipo.openDate !== detailData.dates.openDate) {
                    ipo.openDate = detailData.dates.openDate;
                    dateUpdated = true;
                }
                if (detailData.dates.closeDate && ipo.closeDate !== detailData.dates.closeDate) {
                    ipo.closeDate = detailData.dates.closeDate;
                    dateUpdated = true;
                }
                if (detailData.dates.allotmentDate && ipo.allotmentDate !== detailData.dates.allotmentDate) {
                    ipo.allotmentDate = detailData.dates.allotmentDate;
                    dateUpdated = true;
                }
                if (detailData.dates.listingDate && ipo.listingDate !== detailData.dates.listingDate) {
                    ipo.listingDate = detailData.dates.listingDate;
                    dateUpdated = true;
                }
                if (dateUpdated) {
                    updated = true;
                    console.log(`  ✓ Updated Dates for ${ipo.name} (Open: ${ipo.openDate}, Close: ${ipo.closeDate}, Allot: ${ipo.allotmentDate}, List: ${ipo.listingDate})`);
                }
            } else if (ipo.manualDates) {
                console.log(`  🔒 Dates manually locked for ${ipo.name} (Kept custom data)`);
            }

            // ISSUE DETAILS & PRICE BAND AUTO-SYNC
            if (!ipo.manualIssueInfo && detailData.issue) {
                let issueUpdated = false;
                if (detailData.issue.priceBand && (!ipo.priceBand || detailData.issue.priceBand !== ipo.priceBand)) {
                    ipo.priceBand = detailData.issue.priceBand;
                    if (detailData.issue.cutOff) ipo.cutOff = detailData.issue.cutOff;
                    issueUpdated = true;
                } else if (detailData.issue.cutOff && (!ipo.cutOff || ipo.cutOff !== detailData.issue.cutOff)) {
                    ipo.cutOff = detailData.issue.cutOff;
                    issueUpdated = true;
                }
                if (detailData.issue.lotRaw && (!ipo.lotRaw || ipo.lotRaw === 26 || ipo.lotRaw <= 1 || detailData.issue.lotRaw !== ipo.lotRaw)) {
                    ipo.lotRaw = detailData.issue.lotRaw;
                    ipo.lotSize = detailData.issue.lotSize;
                    issueUpdated = true;
                }
                if (detailData.issue.faceValue && (!ipo.faceValue || ipo.faceValue === '₹10 per share' || detailData.issue.faceValue !== ipo.faceValue)) {
                    ipo.faceValue = detailData.issue.faceValue;
                    issueUpdated = true;
                }
                if (detailData.issue.totalSize && (!ipo.totalSize || ipo.totalSize === 'N/A' || detailData.issue.totalSize !== ipo.totalSize)) {
                    ipo.totalSize = detailData.issue.totalSize;
                    issueUpdated = true;
                }
                if (detailData.issue.freshIssue && (!ipo.freshIssue || ipo.freshIssue === 'N/A' || detailData.issue.freshIssue !== ipo.freshIssue)) {
                    ipo.freshIssue = detailData.issue.freshIssue;
                    issueUpdated = true;
                }
                if (detailData.issue.ofs && (!ipo.ofs || ipo.ofs === 'N/A' || detailData.issue.ofs !== ipo.ofs)) {
                    ipo.ofs = detailData.issue.ofs;
                    issueUpdated = true;
                }
                if (detailData.issue.listingAt && (!ipo.listingAt || ipo.listingAt === 'BSE, NSE' || detailData.issue.listingAt !== ipo.listingAt)) {
                    ipo.listingAt = detailData.issue.listingAt;
                    issueUpdated = true;
                }
                if (detailData.issue.empDiscount && (!ipo.empDiscount || ipo.empDiscount === 'Nil' || detailData.issue.empDiscount !== ipo.empDiscount)) {
                    ipo.empDiscount = detailData.issue.empDiscount;
                    issueUpdated = true;
                }
                if (issueUpdated) {
                    updated = true;
                    console.log(`  ✓ Updated Issue Details & Price Band for ${ipo.name}`);
                }
            } else if (ipo.manualIssueInfo) {
                console.log(`  🔒 Issue Info manually locked for ${ipo.name} (Kept custom data)`);
            }

            // Update custom lots
            if (!ipo.manualLots && detailData.customLots) {
                ipo.customLots = detailData.customLots;
                updated = true;
                console.log(`  ✓ Updated Lot Sizes for ${ipo.name}:`, JSON.stringify(detailData.customLots));
            } else if (ipo.manualLots) {
                console.log(`  🔒 Lot Sizes manually locked for ${ipo.name} (Kept custom data)`);
            }

            // Update Company Financials
            if (!ipo.manualFin && detailData.fin) {
                const detailHasData = Object.values(detailData.fin).some(f => f && f.ast && f.ast !== '-');
                if (detailHasData) {
                    const detailCount = Object.values(detailData.fin).filter(f => f && f.ast && f.ast !== '-').length;
                    const existingCount = ipo.fin ? Object.values(ipo.fin).filter(f => f && f.ast && f.ast !== '-').length : 0;
                    if (detailCount >= existingCount || JSON.stringify(ipo.fin) !== JSON.stringify(detailData.fin)) {
                        ipo.fin = detailData.fin;
                        updated = true;
                        console.log(`  ✓ Updated Financials for ${ipo.name}`);
                    }
                }
            } else if (ipo.manualFin) {
                console.log(`  🔒 Financials manually locked for ${ipo.name} (Kept custom data)`);
            }

            // Update Valuation Ratios
            if (!ipo.manualValuation && detailData.valuation) {
                if (!ipo.valuation) ipo.valuation = {};
                let valFilled = false;
                Object.keys(detailData.valuation).forEach(vk => {
                    if (!ipo.valuation[vk] || ipo.valuation[vk] === '-' || ipo.valuation[vk] === '') {
                        ipo.valuation[vk] = detailData.valuation[vk];
                        valFilled = true;
                    }
                });
                if (valFilled) {
                    updated = true;
                    console.log(`  ✓ Updated Valuation Ratios for ${ipo.name}`);
                }
            } else if (ipo.manualValuation) {
                console.log(`  🔒 Valuation manually locked for ${ipo.name} (Kept custom data)`);
            }

            // Update Reservation Quota
            if (!ipo.manualReservation && detailData.reservation) {
                const isDefault = !ipo.reservation || (
                    ipo.reservation.length === 3 &&
                    ipo.reservation[0].percentage === "50%" &&
                    ipo.reservation[1].percentage === "15%" &&
                    ipo.reservation[2].percentage === "35%" &&
                    !ipo.reservation[0].shares
                );
                if (isDefault || JSON.stringify(ipo.reservation) !== JSON.stringify(detailData.reservation)) {
                    ipo.reservation = detailData.reservation;
                    updated = true;
                    console.log(`  ✓ Updated Reservation Quota for ${ipo.name}:`, JSON.stringify(detailData.reservation));
                }
            } else if (ipo.manualReservation) {
                console.log(`  🔒 Reservation Quota manually locked for ${ipo.name} (Kept custom data)`);
            }

            // Update IPO Registrar details without overwriting manually configured registrar URLs
            if (detailData.registrar) {
                const chReg = detailData.registrar;
                const existingUrl = (ipo.registrarUrl || '').trim();
                const existingMatched = existingUrl ? resolveMasterRegistrar('', existingUrl) : null;
                let regUpdated = false;

                if (!existingUrl && chReg.registrarUrl) {
                    ipo.registrarUrl = chReg.registrarUrl;
                    regUpdated = true;
                }

                // Backfill metadata when URL came from empty field or matches the same registrar
                const sameOrUnsetRegistrar = !existingMatched || !chReg.registrarId || existingMatched.id === chReg.registrarId;
                if (sameOrUnsetRegistrar) {
                    if (!ipo.registrarId && chReg.registrarId) { ipo.registrarId = chReg.registrarId; regUpdated = true; }
                    if (!ipo.regName && chReg.regName) { ipo.regName = chReg.regName; regUpdated = true; }
                    if (!ipo.regWeb && chReg.regWeb) { ipo.regWeb = chReg.regWeb; regUpdated = true; }
                    if (!ipo.regMobile && chReg.regMobile) { ipo.regMobile = chReg.regMobile; regUpdated = true; }
                    if (!ipo.regEmail && chReg.regEmail) { ipo.regEmail = chReg.regEmail; regUpdated = true; }
                } else if (existingMatched) {
                    if (!ipo.registrarId && existingMatched.id) { ipo.registrarId = existingMatched.id; regUpdated = true; }
                    if (!ipo.regName && existingMatched.name) { ipo.regName = existingMatched.name; regUpdated = true; }
                    if (!ipo.regWeb && existingMatched.website) { ipo.regWeb = existingMatched.website; regUpdated = true; }
                }

                if (regUpdated) {
                    updated = true;
                    console.log(`  ✓ Auto-Matched Registrar for ${ipo.name}: ${ipo.regName || ipo.registrarId} (${ipo.registrarUrl})`);
                }
            }

            // Update Company Contact Details unless manually locked
            if (!ipo.manualCompanyContact && detailData.companyContact) {
                const cc = detailData.companyContact;
                let ccUpdated = false;
                const applyCc = (field, val) => {
                    const cleanVal = String(val || "").trim();
                    if (cleanVal && ipo[field] !== cleanVal) {
                        ipo[field] = cleanVal;
                        ccUpdated = true;
                    }
                };
                applyCc("companyContactName", cc.name);
                applyCc("companyContactAddress", cc.address);
                applyCc("companyContactPhone", cc.phone);
                applyCc("companyContactEmail", cc.email);
                applyCc("companyContactWebsite", cc.website);
                if (ccUpdated) {
                    updated = true;
                    console.log(`  ✓ Updated Company Contact Details for ${ipo.name}: ${ipo.companyContactName || ipo.companyContactEmail || ipo.companyContactWebsite}`);
                }
            } else if (ipo.manualCompanyContact) {
                console.log(`  🔒 Company Contact Details manually locked for ${ipo.name} (Kept custom data)`);
            }
        }
    }

    if (await enrichIpoMarketData(ipo, detailData, istTodayStr)) {
        updated = true;
    }
    if (updated) {
        ipo.lastUpdated = new Date().toISOString();
    }
    return updated;
}

const MAX_JSONBIN_BYTES = 90000;

function sortIpoIdsForJsonBin(dbData) {
    return Object.keys(dbData || {}).sort((a, b) => {
        const ia = dbData[a] || {};
        const ib = dbData[b] || {};
        const priority = (x) => {
            const hasOpen = x.openDate && x.openDate !== 'N/A';
            const hasList = x.listingDate && x.listingDate !== 'N/A';
            const isOut = Boolean(x.isAllotmentOut);
            return (!isOut || !hasList || !hasOpen) ? 2 : 1;
        };
        const pa = priority(ia);
        const pb = priority(ib);
        if (pa !== pb) return pb - pa;
        const da = String(ia.openDate || ia.closeDate || ia.listingDate || ia.lastUpdated || '');
        const db = String(ib.openDate || ib.closeDate || ib.listingDate || ib.lastUpdated || '');
        return db.localeCompare(da);
    });
}

function fitJsonBinPayload(dbData, envelopeExtras = {}, maxBytes = MAX_JSONBIN_BYTES) {
    const build = (iposObj) => ({
        ...envelopeExtras,
        ipos: iposObj,
        updatedAt: new Date().toISOString()
    });
    const byteLen = (obj) => Buffer.byteLength(JSON.stringify(obj), 'utf8');
    const fits = (obj) => byteLen(obj) <= maxBytes;

    const working = {};
    for (const [k, v] of Object.entries(dbData || {})) {
        if (v && typeof v === 'object') working[k] = { ...v };
    }

    let candidate = build(working);
    if (fits(candidate)) return { payload: candidate, compacted: false, tier: 0, bytes: byteLen(candidate) };

    // Tier 1: Omit default false manual* flags & null/empty strings
    for (const id of Object.keys(working)) {
        const o = working[id];
        for (const k of Object.keys(o)) {
            if (o[k] === null || o[k] === undefined || o[k] === '' || (k.startsWith('manual') && o[k] === false)) {
                delete o[k];
            }
        }
    }
    candidate = build(working);
    if (fits(candidate)) return { payload: candidate, compacted: true, tier: 1, bytes: byteLen(candidate) };

    // Tier 2: Trim long 'about' descriptions (full copy kept in ipo-data.json)
    const prioritized = sortIpoIdsForJsonBin(working);
    for (let i = prioritized.length - 1; i >= 0; i--) {
        const o = working[prioritized[i]];
        if (typeof o.about === 'string' && o.about.length > 160) {
            o.about = o.about.slice(0, 157).trim() + '...';
            candidate = build(working);
            if (fits(candidate)) return { payload: candidate, compacted: true, tier: 2, bytes: byteLen(candidate) };
        }
    }

    // Tier 3: Strip bulky archival tables on oldest listed IPOs
    for (let i = prioritized.length - 1; i >= 0; i--) {
        const o = working[prioritized[i]];
        for (const heavyKey of ['about', 'subApps', 'customLots', 'fin', 'valuation']) {
            delete o[heavyKey];
        }
        candidate = build(working);
        if (fits(candidate)) return { payload: candidate, compacted: true, tier: 3, bytes: byteLen(candidate) };
    }

    // Tier 4: Keep active + newest IPOs within JSONBin limit (full archive stays in ipo-data.json)
    while (prioritized.length > 1) {
        const oldestId = prioritized.pop();
        delete working[oldestId];
        candidate = build(working);
        if (fits(candidate)) return { payload: candidate, compacted: true, tier: 4, bytes: byteLen(candidate) };
    }

    return { payload: build(working), compacted: true, tier: 4, bytes: byteLen(build(working)) };
}

function mergeIpoRecords(localRec = {}, cloudRec = {}) {
    if (!localRec || typeof localRec !== 'object') return cloudRec;
    if (!cloudRec || typeof cloudRec !== 'object') return localRec;

    const localMs = localRec.lastUpdated ? new Date(localRec.lastUpdated).getTime() : 0;
    const cloudMs = cloudRec.lastUpdated ? new Date(cloudRec.lastUpdated).getTime() : 0;
    const merged = (cloudMs > localMs) ? { ...localRec, ...cloudRec } : { ...cloudRec, ...localRec };

    // Protect full 'about' & archival sub-tables from compacted JSONBin copies
    if (localRec.about && (!cloudRec.about || (typeof cloudRec.about === 'string' && cloudRec.about.endsWith('...') && localRec.about.length > cloudRec.about.length))) {
        merged.about = localRec.about;
    }
    for (const key of ['fin', 'valuation', 'customLots', 'subApps', 'subShares', 'reservation']) {
        if (localRec[key] !== undefined && (cloudRec[key] === undefined || cloudRec[key] === null)) {
            merged[key] = localRec[key];
        }
    }
    if (cloudMs > localMs && Array.isArray(cloudRec.subShares)) {
        merged.subShares = cloudRec.subShares;
    }
    if (cloudMs > localMs && Array.isArray(cloudRec.subApps)) {
        merged.subApps = cloudRec.subApps;
    }
    return merged;
}

function extractChittorgarhTargetParts(rawUrl = '') {
    const clean = String(rawUrl || '').trim();
    const numMatch = clean.match(/\/(\d+)\/?(?:\?|#|$)/);
    const slugMatch = clean.match(/\/ipo\/([^\/]+)/i);
    return {
        raw: clean,
        numId: numMatch ? numMatch[1] : '',
        slug: slugMatch ? slugMatch[1].toLowerCase() : ''
    };
}

async function loadMergedIpoMap() {
    let localArchive = {};
    try {
        if (fs.existsSync('ipo-data.json')) {
            const rawLocal = JSON.parse(fs.readFileSync('ipo-data.json', 'utf8'));
            localArchive = (rawLocal && rawLocal.ipos && typeof rawLocal.ipos === 'object') ? rawLocal.ipos : (rawLocal || {});
        }
    } catch (localErr) {
        console.warn("⚠️ Could not read local ipo-data.json:", localErr.message);
    }

    let recordEnvelope = {};
    let cloudMap = {};
    try {
        console.log("🔄 Fetching Master IPO data from JSONBin.io...");
        const response = await axios.get(`https://api.jsonbin.io/v3/b/${ADMIN_BIN_ID}/latest?t=${Date.now()}`, {
            headers: { 'X-Master-Key': ADMIN_API_KEY },
            timeout: 12000
        });
        recordEnvelope = (response.data && response.data.record && typeof response.data.record === 'object')
            ? response.data.record
            : {};
        cloudMap = recordEnvelope.ipos || response.data.record || {};
    } catch (jbErr) {
        console.warn("⚠️ JSONBin read failed, proceeding with local ipo-data.json archive:", jbErr.message);
    }

    let dbData = {};
    const hasLocalArchive = localArchive && Object.keys(localArchive).length > 0;
    const hasCloudMap = cloudMap && Object.keys(cloudMap).length > 0;
    if (hasLocalArchive) {
        for (const [id, rec] of Object.entries(localArchive)) {
            dbData[id] = hasCloudMap ? mergeIpoRecords(rec, cloudMap[id]) : rec;
        }
        if (hasCloudMap) {
            for (const [id, rec] of Object.entries(cloudMap)) {
                if (!dbData[id] && rec && typeof rec === 'object') {
                    dbData[id] = rec;
                }
            }
        }
    } else if (hasCloudMap) {
        dbData = cloudMap;
    }

    return { dbData, recordEnvelope };
}

async function syncAllIposFromChittorgarh(targetIpoId = '', targetChittorgarhUrl = '') {
    try {
        let { dbData, recordEnvelope } = await loadMergedIpoMap();

        if (!dbData || typeof dbData !== 'object' || Object.keys(dbData).length === 0) {
            if (!targetChittorgarhUrl) {
                console.log("❌ No IPO data found in cloud or local archive.");
                return;
            }
            dbData = {};
        }

        let updated = false;
        const istTodayStr = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
        const cleanTargetId = String(targetIpoId || '').trim().toUpperCase();
        const cleanTargetUrl = String(targetChittorgarhUrl || '').trim();

        if (cleanTargetId || cleanTargetUrl) {
            let matchedKey = cleanTargetId
                ? Object.keys(dbData).find(k => k.toUpperCase() === cleanTargetId)
                : '';

            // 1. If a Chittorgarh URL was supplied without an ID, match existing IPO by URL/numeric ID/slug
            if (!matchedKey && cleanTargetUrl && !cleanTargetId) {
                const { numId, slug } = extractChittorgarhTargetParts(cleanTargetUrl);
                matchedKey = Object.keys(dbData).find(k => {
                    const u = String(dbData[k]?.chittorgarhKey || dbData[k]?.chittorgarh_key || '').trim();
                    if (!u) return false;
                    if (u.toLowerCase() === cleanTargetUrl.toLowerCase()) return true;
                    if (numId && new RegExp(`/${numId}(?:/|$)`).test(u)) return true;
                    if (slug && u.toLowerCase().includes(slug)) return true;
                    return false;
                });
            }

            // 2. Prefix initials match ONLY when bare initials are passed (never generic 'IPO' or codes with trailing digits like 'IPO880')
            if (!matchedKey && cleanTargetId && !/\d+$/.test(cleanTargetId) && cleanTargetId.length >= 2 && cleanTargetId !== 'IPO') {
                matchedKey = Object.keys(dbData).find(k => k.toUpperCase().startsWith(cleanTargetId));
            }

            // 3. Explicit numeric/slug/name lookup ONLY when caller didn't pass a Chittorgarh URL to create a missing IPO
            if (!matchedKey && cleanTargetId && !cleanTargetUrl) {
                const isGeneratedCode = /^(?:IPO|[A-Z]{2,4})\d+$/.test(cleanTargetId);
                if (/^\d{3,}$/.test(cleanTargetId)) {
                    matchedKey = Object.keys(dbData).find(k => {
                        const u = String(dbData[k]?.chittorgarhKey || dbData[k]?.chittorgarh_key || '').toLowerCase();
                        return new RegExp(`/${cleanTargetId}(?:/|$)`).test(u);
                    });
                } else if (!isGeneratedCode && cleanTargetId.length >= 4) {
                    matchedKey = Object.keys(dbData).find(k => {
                        const u = String(dbData[k]?.chittorgarhKey || dbData[k]?.chittorgarh_key || '').toLowerCase();
                        const n = String(dbData[k]?.name || '').toLowerCase();
                        return u.includes(cleanTargetId.toLowerCase()) || n.includes(cleanTargetId.toLowerCase());
                    });
                }
            }

            if (matchedKey) {
                if (cleanTargetUrl && !dbData[matchedKey].chittorgarhKey && !dbData[matchedKey].chittorgarh_key) {
                    dbData[matchedKey].chittorgarhKey = cleanTargetUrl;
                    updated = true;
                }
                console.log(`🎯 Fast Single-IPO Sync mode for: ${matchedKey} (requested: ${cleanTargetId || cleanTargetUrl})`);
                const synced = await syncSingleIpoRecord(dbData[matchedKey], istTodayStr);
                if (synced) updated = true;
            } else if (cleanTargetUrl) {
                const newId = cleanTargetId || ('IPO' + Math.floor(100 + Math.random() * 900));
                const { slug } = extractChittorgarhTargetParts(cleanTargetUrl);
                const fallbackName = slug
                    ? slug.replace(/-ipo$/i, '').split('-').filter(Boolean).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ') + ' IPO Details'
                    : 'New IPO';
                dbData[newId] = {
                    id: newId,
                    name: 'New IPO',
                    chittorgarhKey: cleanTargetUrl,
                    type: 'Mainboard'
                };
                console.log(`🆕 Creating & syncing missing target IPO ${newId} from Chittorgarh URL: ${cleanTargetUrl}`);
                await syncSingleIpoRecord(dbData[newId], istTodayStr);
                if (!dbData[newId].name || dbData[newId].name === 'New IPO') {
                    dbData[newId].name = fallbackName;
                }
                updated = true;
            } else {
                console.warn(`⚠️ Target IPO ID "${cleanTargetId}" not found in JSONBin (skipping unsafe fallback prefix match). Auto-syncing active IPOs instead...`);
                const activeIds = Object.keys(dbData).filter(id => !isIpoHistoricalComplete(dbData[id], istTodayStr));
                for (const id of activeIds) {
                    const r = await syncSingleIpoRecord(dbData[id], istTodayStr);
                    if (r) updated = true;
                }
            }
        } else {
            const allIds = Object.keys(dbData).filter(id => !isIpoHistoricalComplete(dbData[id], istTodayStr));
            console.log(`📋 Syncing ${allIds.length}/${Object.keys(dbData).length} active or incomplete IPO(s) in batches of 5...`);
            for (let i = 0; i < allIds.length; i += 5) {
                const batch = allIds.slice(i, i + 5);
                const results = await Promise.all(batch.map(id => syncSingleIpoRecord(dbData[id], istTodayStr)));
                if (results.some(Boolean)) updated = true;
            }
        }

        // Always save ipo-data.json locally so the repo has up-to-date data and git add never fails
        try {
            fs.writeFileSync('ipo-data.json', JSON.stringify(dbData, null, 2), 'utf8');
            console.log("💾 Saved updated ipo-data.json locally.");
        } catch (e) {
            console.warn("Could not write local ipo-data.json:", e.message);
        }

        if (updated) {
            console.log("\n☁️ Saving updated data back to JSONBin.io...");
            const envelopeExtras = {};
            if (recordEnvelope && recordEnvelope.ipos) {
                for (const [k, v] of Object.entries(recordEnvelope)) {
                    if (k !== 'ipos' && k !== 'updatedAt') envelopeExtras[k] = v;
                }
            }
            const { payload: putPayload, compacted, tier, bytes } = fitJsonBinPayload(dbData, envelopeExtras, MAX_JSONBIN_BYTES);
            if (compacted) {
                console.log(`📦 Auto-compacted JSONBin payload (Tier ${tier}): ${(bytes / 1024).toFixed(1)} KB (full master stored in ipo-data.json)`);
            }
            await axios.put(`https://api.jsonbin.io/v3/b/${ADMIN_BIN_ID}`, putPayload, {
                headers: {
                    'Content-Type': 'application/json',
                    'X-Master-Key': ADMIN_API_KEY
                }
            });
            console.log("🎉 Successfully synced IPO data to cloud!");
        } else {
            console.log("ℹ️ No updates needed or keys missing.");
        }

    } catch (err) {
        console.error("Sync error:", err);
    }
}

// Arguments & Auto-Repeat Configuration
const args = process.argv.slice(2);
const runOnce = args.includes('--once') || args.includes('-1');
const ipoArg = args.find(a => a.startsWith('--ipo='));
const cliTargetIpoId = ipoArg ? ipoArg.slice('--ipo='.length).trim().toUpperCase() : '';
const chittorgarhArg = args.find(a => a.startsWith('--chittorgarh='));
const cliTargetChittorgarhUrl = chittorgarhArg
    ? chittorgarhArg.slice('--chittorgarh='.length).trim()
    : String(process.env.TARGET_CHITTORGARH_URL || '').trim();
const iposOnly = args.includes('--ipos-only') || Boolean(cliTargetIpoId) || Boolean(cliTargetChittorgarhUrl);

let intervalMinutes = 1;
const intervalArgIndex = args.findIndex(arg => arg === '--interval' || arg === '-i');
if (intervalArgIndex !== -1 && args[intervalArgIndex + 1]) {
    const parsed = parseInt(args[intervalArgIndex + 1], 10);
    if (!isNaN(parsed) && parsed > 0) intervalMinutes = parsed;
}

let isRunning = false;

async function executeSync() {
    if (isRunning) {
        console.log("⚠️ Previous sync still in progress, skipping duplicate run.");
        return;
    }
    isRunning = true;
    const now = new Date();
    const timeStr = now.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    console.log(`\n======================================================`);
    console.log(`🚀 [${timeStr}] Starting IPO sync check...`);
    console.log(`======================================================`);

    try {
        await syncAllIposFromChittorgarh(cliTargetIpoId, cliTargetChittorgarhUrl);
        if (!iposOnly) {
            try {
                await fetchAndSaveFiiDiiData();
            } catch (fiiErr) {
                console.error("⚠️ FII/DII sync error:", fiiErr.message);
            }
            try {
                await fetchAndSaveFnoData();
            } catch (fnoErr) {
                console.error("⚠️ FII F&O sync error:", fnoErr.message);
            }
            try {
                await scrapeIndices();
            } catch (indErr) {
                console.error("⚠️ Indices sync error:", indErr.message);
            }
            try {
                await scrapeIndexStocks();
            } catch (stkErr) {
                console.error("⚠️ Index Stocks sync error:", stkErr.message);
            }
        } else {
            console.log("⚡ Skipped FII/Indices scrapes (fast IPO-only sync mode).");
        }
    } catch (e) {
        console.error("❌ Sync execution error:", e.message);
    } finally {
        isRunning = false;
    }

    if (!runOnce) {
        const nextDate = new Date(Date.now() + intervalMinutes * 60 * 1000);
        const nextTimeStr = nextDate.toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit' });
        console.log(`\n⏳ Next auto-sync scheduled at: ${nextTimeStr} (in ${intervalMinutes} minutes)`);
        console.log(`💡 Press Ctrl+C in this terminal anytime to stop.`);
        console.log(`------------------------------------------------------\n`);
    }
}

async function main() {
    console.log(`\n======================================================`);
    console.log(`📊 IPO AUTO-SYNC SERVICE`);
    console.log(`⏰ Mode: ${runOnce ? 'Single Run (--once)' : `Continuous Auto-Sync (Every ${intervalMinutes} mins)`}`);
    console.log(`======================================================`);

    await executeSync();

    if (!runOnce) {
        setInterval(executeSync, intervalMinutes * 60 * 1000);
    }
}

if (process.argv[1] && process.argv[1].endsWith("sync-cron.js")) {
    main();
}

export { 
    syncAllIposFromChittorgarh,
    loadMergedIpoMap,
    applyLiveSubscriptionToIpo,
    enrichIpoMarketData,
    fetchMoneycontrolExchangeFeeds,
    get_Chittorgarh_details_data,
    get_Chittorgarh_subscription_data,
    resolveMasterRegistrar,
    extractChittorgarhRegistrar,
    extractChittorgarhCompanyContact,
    getDetailUrl,
    getSubscriptionUrl,
    parseSingleDate,
    parseIpoDateRange
};