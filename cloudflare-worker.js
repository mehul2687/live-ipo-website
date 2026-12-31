/**
 * LiveIPO Cloud Sync & Allotment Proxy - Cloudflare Worker
 * Safely holds GITHUB_PAT (and optional ADMIN_KEY) in Cloudflare Secrets,
 * AND provides live CORS-enabled Registrar Allotment Lookup endpoints for LiveIPO.in.
 *
 * Required Cloudflare Secret:
 *   - GITHUB_PAT : Classic PAT with `repo` and `workflow` scopes
 * Optional Cloudflare Secret:
 *   - ADMIN_KEY  : Custom PIN required from Admin UI (leave unset for origin-locked one-click sync)
 */

const OWNER_REPO = "mehul2687/live-ipo-website";
const WORKFLOW_FILE = "sync.yml";
const ALLOTMENT_POSTER_WORKFLOW = "ipo-allotment-poster-telegram.yml";
const NEW_IPO_POSTER_WORKFLOW = "ipo-new-poster-telegram.yml";
const SUB_POSTER_WORKFLOW = "ipo-sub-poster-telegram.yml";
const LISTING_POSTER_WORKFLOW = "ipo-listing-poster-telegram.yml";
const FII_POSTER_WORKFLOW = "fii-poster-telegram.yml";
const JSONBIN_BIN_ID = "6aaf80f9ac6210605ae1bce6";
const IST_OFFSET_MS = 330 * 60 * 1000;
const MARKET_OPEN_MINUTES_IST = 9 * 60 + 30;  // 09:30 IST
const MARKET_CLOSE_MINUTES_IST = 17 * 60 + 30; // 17:30 IST

const ALLOWED_ORIGINS = [
  "https://liveipo.in",
  "https://www.liveipo.in",
  "https://mehul2687.github.io"
];

const APP_ORIGINS = new Set([
  "https://localhost",
  "http://localhost",
  "capacitor://localhost",
  "ionic://localhost"
]);

const CAPTCHA_GATED_REGISTRARS = new Set([
  "CAMEO",
  "INTEGRATED",
  "BEETALFC",
  "ALANKIT",
  "ANKIT",
  "MUDRA",
  "NSE",
  "BSE"
]);

const DEFAULT_HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept-Language": "en-US,en;q=0.9"
};

function isAdminOrigin(origin) {
  if (!origin) return false;
  if (ALLOWED_ORIGINS.includes(origin)) return true;
  return /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

function isAllowedOrigin(origin) {
  if (isAdminOrigin(origin)) return true;
  if (!origin) return false;
  if (APP_ORIGINS.has(origin.toLowerCase())) return true;
  return /^https:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

const GOOGLE_CLIENT_ID = "207372613533-2lvj2glt01tn79f5tnd38kcc6d74h2ch.apps.googleusercontent.com";
const USER_SESSION_TTL_SEC = 365 * 24 * 60 * 60; // 1 year signed session
const USER_DEMAT_MAX_ACCOUNTS = 100;
const ADMIN_SESSION_TTL_SEC = 12 * 60 * 60; // 12 hours admin session
const ADMIN_USERS_KV_KEY = "admin:users";
const ADMIN_RL_MAX_FAILS = 5;
const ADMIN_RL_WINDOW_SEC = 15 * 60;
const ADMIN_PBKDF2_ITERATIONS = 100000;

function base64UrlEncodeBytes(bytes) {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlDecodeToBytes(str) {
  const clean = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? "" : "=".repeat(4 - (clean.length % 4));
  const bin = atob(clean + pad);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function constantTimeEqual(a, b) {
  const sa = String(a || "");
  const sb = String(b || "");
  if (sa.length !== sb.length) return false;
  let diff = 0;
  for (let i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function getUserSessionSecret(env) {
  const raw = (env.USER_AUTH_SECRET || env.GITHUB_PAT || "").trim();
  return raw ? `liveipo-user-session-v1:${raw}` : "";
}

async function importHmacKey(secretStr) {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(secretStr),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

async function signUserSessionToken(env, userObj) {
  const secret = getUserSessionSecret(env);
  if (!secret) throw new Error("Missing server session secret");
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = {
    email: String(userObj.email || "").trim().toLowerCase(),
    name: String(userObj.name || "User").trim().slice(0, 120),
    provider: String(userObj.provider || "email").trim().slice(0, 32),
    iat: nowSec,
    exp: nowSec + USER_SESSION_TTL_SEC
  };
  const enc = new TextEncoder();
  const payloadB64 = base64UrlEncodeBytes(enc.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  const sigB64 = base64UrlEncodeBytes(new Uint8Array(sigBuf));
  return `${payloadB64}.${sigB64}`;
}

async function verifyUserSessionToken(request, env) {
  const secret = getUserSessionSecret(env);
  if (!secret) return { ok: false, status: 500, error: "Server auth secret not configured" };

  const authHeader = (request.headers.get("Authorization") || "").trim();
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : (request.headers.get("x-session-token") || "").trim();

  if (!token || !token.includes(".")) {
    return { ok: false, status: 401, error: "Missing session token. Please sign in again." };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, status: 401, error: "Invalid session token format." };
  }

  try {
    const enc = new TextEncoder();
    const key = await importHmacKey(secret);
    const expectedSig = base64UrlEncodeBytes(
      new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(parts[0])))
    );
    if (!constantTimeEqual(parts[1], expectedSig)) {
      return { ok: false, status: 401, error: "Invalid session signature. Please sign in again." };
    }
    const payloadJson = new TextDecoder().decode(base64UrlDecodeToBytes(parts[0]));
    const payload = JSON.parse(payloadJson);
    const email = String(payload.email || "").trim().toLowerCase();
    const nowSec = Math.floor(Date.now() / 1000);
    if (!email || !payload.exp || nowSec > Number(payload.exp)) {
      return { ok: false, status: 401, error: "Session expired. Please sign in again." };
    }
    return { ok: true, user: { email, name: payload.name || "User", provider: payload.provider || "email" } };
  } catch (_) {
    return { ok: false, status: 401, error: "Malformed session token. Please sign in again." };
  }
}

async function hashUserPassword(password, saltHex) {
  const enc = new TextEncoder();
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(`${saltHex}:${password}`));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function generateHexSalt(byteLen = 16) {
  const bytes = new Uint8Array(byteLen);
  crypto.getRandomValues(bytes);
  return Array.from(bytes).map(b => b.toString(16).padStart(2, "0")).join("");
}

function getAdminSessionSecret(env) {
  const raw = (env.ADMIN_SESSION_SECRET || env.ADMIN_KEY || env.GITHUB_PAT || "").trim();
  return raw ? `liveipo-admin-session-v1:${raw}` : "";
}

function normalizeAdminUsername(raw) {
  const clean = String(raw || "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,31}$/.test(clean)) return "";
  return clean;
}

async function hashAdminPassword(password, saltHex, iterations = ADMIN_PBKDF2_ITERATIONS) {
  const enc = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    enc.encode(String(password || "")),
    { name: "PBKDF2" },
    false,
    ["deriveBits"]
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: enc.encode(String(saltHex || "")),
      iterations,
      hash: "SHA-256"
    },
    baseKey,
    256
  );
  return Array.from(new Uint8Array(derived)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function getAdminUsersMap(env) {
  if (!env.USER_STORE) return null;
  const stored = await env.USER_STORE.get(ADMIN_USERS_KV_KEY, "json");
  return (stored && typeof stored === "object" && !Array.isArray(stored)) ? stored : {};
}

async function saveAdminUsersMap(env, usersMap) {
  await env.USER_STORE.put(ADMIN_USERS_KV_KEY, JSON.stringify(usersMap));
}

function sanitizeAdminUserPublic(rec) {
  return {
    username: rec.username,
    displayName: rec.displayName || rec.username,
    role: rec.role === "owner" ? "owner" : "admin",
    bootstrapPassword: Boolean(rec.bootstrapPassword),
    createdAt: rec.createdAt || null,
    updatedAt: rec.updatedAt || null
  };
}

async function signAdminSessionToken(env, userRec) {
  const secret = getAdminSessionSecret(env);
  if (!secret) throw new Error("Missing admin session secret");
  const nowSec = Math.floor(Date.now() / 1000);
  const expSec = nowSec + ADMIN_SESSION_TTL_SEC;
  const payload = {
    typ: "admin",
    u: userRec.username,
    role: userRec.role === "owner" ? "owner" : "admin",
    tv: Number(userRec.tokenVersion || 1),
    iat: nowSec,
    exp: expSec
  };
  const enc = new TextEncoder();
  const payloadB64 = base64UrlEncodeBytes(enc.encode(JSON.stringify(payload)));
  const key = await importHmacKey(secret);
  const sigBuf = await crypto.subtle.sign("HMAC", key, enc.encode(payloadB64));
  const sigB64 = base64UrlEncodeBytes(new Uint8Array(sigBuf));
  return { token: `${payloadB64}.${sigB64}`, expiresAt: expSec * 1000 };
}

async function verifyAdminSessionToken(request, env) {
  const secret = getAdminSessionSecret(env);
  if (!secret) return { ok: false, status: 500, error: "Server admin auth secret not configured." };

  const authHeader = (request.headers.get("Authorization") || "").trim();
  const token = authHeader.toLowerCase().startsWith("bearer ")
    ? authHeader.slice(7).trim()
    : "";

  if (!token || !token.includes(".")) {
    return { ok: false, status: 401, error: "Admin session missing. Please log in." };
  }
  const parts = token.split(".");
  if (parts.length !== 2) {
    return { ok: false, status: 401, error: "Invalid admin session format." };
  }

  try {
    const enc = new TextEncoder();
    const key = await importHmacKey(secret);
    const expectedSig = base64UrlEncodeBytes(
      new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(parts[0])))
    );
    if (!constantTimeEqual(parts[1], expectedSig)) {
      return { ok: false, status: 401, error: "Invalid admin session signature." };
    }
    const payload = JSON.parse(new TextDecoder().decode(base64UrlDecodeToBytes(parts[0])));
    const nowSec = Math.floor(Date.now() / 1000);
    if (payload.typ !== "admin" || !payload.u || !payload.exp || nowSec > Number(payload.exp)) {
      return { ok: false, status: 401, error: "Admin session expired. Please log in again." };
    }
    if (env.USER_STORE) {
      const usersMap = await getAdminUsersMap(env);
      const rec = usersMap && usersMap[payload.u];
      if (!rec) {
        return { ok: false, status: 401, error: "Admin account no longer active." };
      }
      if (Number(rec.tokenVersion || 1) !== Number(payload.tv || 1)) {
        return { ok: false, status: 401, error: "Admin password changed. Please log in again." };
      }
      return { ok: true, user: sanitizeAdminUserPublic(rec), record: rec, usersMap };
    }
    return {
      ok: true,
      user: { username: payload.u, displayName: payload.u, role: payload.role || "owner", bootstrapPassword: false },
      record: null,
      usersMap: null
    };
  } catch (_) {
    return { ok: false, status: 401, error: "Malformed admin session token." };
  }
}

function getClientIpKey(request) {
  const ip = (request.headers.get("CF-Connecting-IP") || request.headers.get("x-forwarded-for") || "unknown").split(",")[0].trim();
  return `admin_rl:${ip.slice(0, 64)}`;
}

async function checkAdminRateLimit(env, request) {
  if (!env.USER_STORE) return { blocked: false };
  const key = getClientIpKey(request);
  const data = await env.USER_STORE.get(key, "json");
  if (!data || typeof data !== "object") return { blocked: false };
  const nowSec = Math.floor(Date.now() / 1000);
  if (data.blockedUntil && nowSec < Number(data.blockedUntil)) {
    return { blocked: true, retryAfterSec: Math.max(1, Number(data.blockedUntil) - nowSec) };
  }
  return { blocked: false, fails: Number(data.fails || 0) };
}

async function recordAdminLoginFailure(env, request) {
  if (!env.USER_STORE) return;
  const key = getClientIpKey(request);
  const prev = await env.USER_STORE.get(key, "json");
  const fails = Number(prev?.fails || 0) + 1;
  const nowSec = Math.floor(Date.now() / 1000);
  const payload = fails >= ADMIN_RL_MAX_FAILS
    ? { fails, blockedUntil: nowSec + ADMIN_RL_WINDOW_SEC }
    : { fails, blockedUntil: 0 };
  await env.USER_STORE.put(key, JSON.stringify(payload), { expirationTtl: ADMIN_RL_WINDOW_SEC });
}

async function clearAdminLoginFailures(env, request) {
  if (!env.USER_STORE) return;
  await env.USER_STORE.delete(getClientIpKey(request));
}

async function authorizeAdminRequest(request, env, origin) {
  if (origin && !isAdminOrigin(origin)) {
    return { ok: false, status: 403, error: "Forbidden origin." };
  }
  const authHeader = (request.headers.get("Authorization") || "").trim();
  if (authHeader.toLowerCase().startsWith("bearer ")) {
    return verifyAdminSessionToken(request, env);
  }
  const requiredPin = (env.ADMIN_KEY || "").trim();
  const providedPin = (request.headers.get("x-admin-key") || "").trim();
  if (requiredPin && providedPin && constantTimeEqual(providedPin, requiredPin)) {
    return {
      ok: true,
      viaPin: true,
      user: { username: "admin-key", displayName: "Admin PIN", role: "owner", bootstrapPassword: false }
    };
  }
  return { ok: false, status: 401, error: "કૃપા કરીને Admin Login કરો (Session ખૂટે છે અથવા સમાપ્ત થયું છે)." };
}

function sanitizeDematAccountItem(raw, fallbackIdx = 0) {
  const item = raw && typeof raw === "object" ? raw : {};
  const type = String(item.type || "CDSL").toUpperCase() === "NSDL" ? "NSDL" : "CDSL";
  const pan = String(item.pan || "").trim().toUpperCase().slice(0, 16);
  const name = String(item.name || "").trim().slice(0, 120);
  if (!name || !pan) return null;
  const id = String(item.id || `demat_${Date.now()}_${fallbackIdx}`).trim().slice(0, 80);
  return {
    id,
    type,
    name,
    pan,
    dpid: type === "NSDL" ? String(item.dpid || "").trim().toUpperCase().slice(0, 16) : "",
    clientId: String(item.clientId || "").trim().slice(0, 40),
    upi: String(item.upi || "").trim().slice(0, 120),
    bankNo: String(item.bankNo || "").trim().slice(0, 40),
    bankName: String(item.bankName || "").trim().slice(0, 80),
    createdAt: item.createdAt ? String(item.createdAt).slice(0, 40) : new Date().toISOString(),
    updatedAt: item.updatedAt ? String(item.updatedAt).slice(0, 40) : new Date().toISOString()
  };
}

function corsHeaders(origin) {
  const allowOrigin = isAllowedOrigin(origin) ? origin : "https://liveipo.in";
  return {
    "Access-Control-Allow-Origin": allowOrigin,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization, x-admin-key, x-session-token",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin"
  };
}

function jsonResponse(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
      ...corsHeaders(origin)
    }
  });
}

function authorizeRequest(request, env, origin, { checkPin = true } = {}) {
  const originAllowed = checkPin ? isAdminOrigin(origin) : isAllowedOrigin(origin);
  if (origin && !originAllowed) {
    return { ok: false, status: 403, error: "Forbidden origin." };
  }
  if (checkPin) {
    const requiredPin = (env.ADMIN_KEY || "").trim();
    if (requiredPin) {
      const provided = (request.headers.get("x-admin-key") || "").trim();
      if (!provided || provided !== requiredPin) {
        return { ok: false, status: 401, error: "Admin Sync PIN અમાન્ય અથવા ખૂટે છે." };
      }
    }
  }
  return { ok: true };
}

function githubHeaders(token) {
  return {
    "Authorization": `Bearer ${token}`,
    "Accept": "application/vnd.github+json",
    "User-Agent": "LiveIPO-Cloudflare-Sync-Worker",
    "Content-Type": "application/json"
  };
}

async function dispatchGithubWorkflow(token, workflowFile, inputs = {}) {
  if (!token || !workflowFile) return { ok: false, skipped: true };
  try {
    const ghRes = await fetch(
      `https://api.github.com/repos/${OWNER_REPO}/actions/workflows/${workflowFile}/dispatches`,
      {
        method: "POST",
        headers: githubHeaders(token),
        body: JSON.stringify({ ref: "main", inputs }),
        signal: AbortSignal.timeout(7000)
      }
    );
    return { ok: ghRes.status === 204 || ghRes.ok, dispatched: ghRes.status === 204 || ghRes.ok, status: ghRes.status };
  } catch (e) {
    return { ok: false, dispatched: false, status: 0, error: e.message || "dispatch failed" };
  }
}

async function dispatchAllotmentPosterWorkflow(token, targetIpoId, forcePost = false) {
  const cleanId = String(targetIpoId || "").trim().toUpperCase();
  if (!token || !cleanId) return { ok: false, skipped: true };
  return dispatchGithubWorkflow(token, ALLOTMENT_POSTER_WORKFLOW, {
    target_ipo_id: cleanId,
    force_post: Boolean(forcePost)
  });
}

// ==========================================================
// ALLOTMENT CHECKER HELPERS (Pure Web APIs - No DOMParser)
// ==========================================================

function decodeHtmlEntities(str) {
  return String(str || "")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeRegistrarId(registrarId, registrarUrl) {
  const combined = `${registrarId || ""} ${registrarUrl || ""}`.toUpperCase();
  if (combined.includes("BIGSHARE")) return "BIGSHARE";
  if (combined.includes("MPMS.MUFG") || combined.includes("MUFG") || combined.includes("LINKINTIME")) return "MUFG";
  if (combined.includes("MAASHITLA")) return "MAASHITLA";
  if (combined.includes("SKYLINERTA") || combined.includes("SKYLINE")) return "SKYLINE";
  if (combined.includes("SATELLITECORPORATE") || combined.includes("SATELLITE")) return "SATELLITE";
  if (combined.includes("KFIN") || combined.includes("KOSMIC") || combined.includes("KPRISM")) return "KFIN";
  if (combined.includes("ABHIPRA")) return "ABHIPRA";
  if (combined.includes("ACCURATE")) return "ACCURATE";
  if (combined.includes("MASSERV") || /\bMAS\b/.test(combined)) return "MAS";
  if (combined.includes("PURVA")) return "PURVA";
  if (combined.includes("CAMEO")) return "CAMEO";
  if (combined.includes("BEETAL")) return "BEETALFC";
  if (combined.includes("INTEGRATED")) return "INTEGRATED";
  if (combined.includes("ALANKIT")) return "ALANKIT";
  if (combined.includes("ANKIT")) return "ANKIT";
  if (combined.includes("MUDRA")) return "MUDRA";
  if (combined.includes("NSEINDIA") || /\bNSE\b/.test(combined)) return "NSE";
  if (combined.includes("BSEINDIA") || /\bBSE\b/.test(combined)) return "BSE";
  return "UNKNOWN";
}

function getRegistrarPortalUrl(regId, fallbackUrl) {
  switch (regId) {
    case "BIGSHARE": return "https://ipo.bigshareonline.com/IPO_Status.html";
    case "MUFG": return "https://in.mpms.mufg.com/Initial_Offer/public-issues.html";
    case "MAASHITLA": return "https://maashitla.com/allotment-status/public-issues";
    case "SKYLINE": return "https://www.skylinerta.com/ipo.php";
    case "SATELLITE": return "https://www.satellitecorporate.com/ipo-query.php";
    case "KFIN": return "https://ipostatus.kfintech.com/";
    case "PURVA": return "https://www.purvashare.com/investor-service/ipo-query";
    case "ABHIPRA": return "https://www.abhipra.com/ipo-status";
    case "ACCURATE": return "https://www.accuratesecurities.com/ipo-details.php";
    case "MAS": return "https://www.masserv.com/opt.asp";
    case "BEETALFC": return "https://beetal.in/investor-services/#IPO_Allotment_Status";
    case "CAMEO": return "https://ipostatus1.cameoindia.com/";
    case "ALANKIT": return "https://ipo.alankit.com/";
    case "INTEGRATED": return "https://www.integratedregistry.in/IRMS_V2/IPOListing.aspx";
    case "MUDRA": return "https://mudrarta.com/ipo.php";
    case "NSE": return "https://www.nseindia.in/invest/check-trades-bids-verify-ipo-bids";
    case "BSE": return "https://www.bseindia.com/investors/appli_check";
    default: return fallbackUrl || "";
  }
}

function normalizeCompanyName(name) {
  return String(name || "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/\./g, " ")
    .replace(/\b(ipo\s*details|ipo|fpo|limited|ltd|private|pvt|india|the|server\s*\d+)\b/gi, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function matchCompanyFromList(companies, targetName, explicitCode) {
  if (!Array.isArray(companies) || companies.length === 0) return null;

  // 1. Exact registrar internal code match
  if (explicitCode) {
    const byCode = companies.find(c => String(c.code).trim() === String(explicitCode).trim());
    if (byCode) return byCode;
  }

  const normTarget = normalizeCompanyName(targetName);
  if (!normTarget) return null;

  // 2. Exact normalized name match
  for (const c of companies) {
    if (normalizeCompanyName(c.name) === normTarget) return c;
  }

  // 3. Compact alphanumeric match (handles "M.K.Sons" vs "M K Sons" vs "MKSons")
  const compactTarget = normTarget.replace(/\s+/g, "");
  for (const c of companies) {
    if (normalizeCompanyName(c.name).replace(/\s+/g, "") === compactTarget) return c;
  }

  // 4. Prefix / substring match (when names differ slightly like "Engineering Services" vs "Engineering")
  if (compactTarget.length >= 5) {
    for (const c of companies) {
      const compactCand = normalizeCompanyName(c.name).replace(/\s+/g, "");
      if (compactCand.length >= 5 && (compactCand.includes(compactTarget) || compactTarget.includes(compactCand))) {
        return c;
      }
    }
  }

  // 5. Token overlap fallback
  const targetTokens = normTarget.split(" ").filter(t => t.length > 1);
  if (targetTokens.length > 0) {
    let best = null;
    let bestScore = 0;
    for (const c of companies) {
      const candTokens = normalizeCompanyName(c.name).split(" ").filter(t => t.length > 1);
      if (candTokens.length === 0) continue;
      const common = targetTokens.filter(t => candTokens.includes(t)).length;
      const score = common / Math.max(targetTokens.length, candTokens.length);
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best && bestScore >= 0.65) return best;
  }

  return null;
}

function parseSelectOptions(html, selectRegex) {
  const match = html.match(selectRegex);
  if (!match) return [];
  const selectHtml = match[0];
  const options = [];
  const optRegex = /<option[^>]*value\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/option>/gi;
  let m;
  while ((m = optRegex.exec(selectHtml)) !== null) {
    const code = decodeHtmlEntities(m[1]);
    const name = decodeHtmlEntities(m[2]);
    if (code && !code.includes("--") && code !== "0" && name && !/^--?\s*select/i.test(name) && !/^choose/i.test(name)) {
      options.push({ code, name });
    }
  }
  return options;
}

async function fetchRegistrarCompanies(regId) {
  if (regId === "BIGSHARE") {
    const res = await fetch("https://ipo.bigshareonline.com/IPO_Status.html", { headers: DEFAULT_HEADERS });
    if (!res.ok) throw new Error(`Bigshare HTTP ${res.status}`);
    const html = await res.text();
    return parseSelectOptions(html, /<select[^>]*id\s*=\s*["']ddlCompany["'][\s\S]*?<\/select>/i);
  }

  if (regId === "KFIN") {
    const indexRes = await fetch("https://ipostatus.kfintech.com/", { headers: DEFAULT_HEADERS });
    if (!indexRes.ok) throw new Error(`KFintech HTTP ${indexRes.status}`);
    const indexHtml = await indexRes.text();
    const jsMatch = indexHtml.match(/static\/js\/(main\.[a-z0-9]+\.js)/i);
    if (!jsMatch) throw new Error("KFintech app bundle reference not found");

    const jsRes = await fetch(`https://ipostatus.kfintech.com/static/js/${jsMatch[1]}`, {
      headers: {
        ...DEFAULT_HEADERS,
        "Accept": "*/*",
        "Referer": "https://ipostatus.kfintech.com/"
      }
    });
    if (!jsRes.ok) throw new Error(`KFintech JS bundle HTTP ${jsRes.status}`);
    const jsText = await jsRes.text();

    const listMatch = jsText.match(/JSON\.parse\('(\[\{"clientId"[\s\S]*?\])'\)/);
    if (!listMatch) return [];
    const arr = JSON.parse(listMatch[1]);
    return Array.isArray(arr) ? arr.map(item => ({ code: String(item.clientId), name: String(item.name || "") })) : [];
  }

  if (regId === "MUFG") {
    const res = await fetch("https://in.mpms.mufg.com/Initial_Offer/IPO.aspx/GetDetails", {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Referer": "https://in.mpms.mufg.com/Initial_Offer/public-issues.html"
      },
      body: "{}"
    });
    if (!res.ok) throw new Error(`MUFG GetDetails HTTP ${res.status}`);
    const data = await res.json();
    const xml = String(data?.d || "");
    const list = [];
    const tableRegex = /<Table>[\s\S]*?<company_id>([\s\S]*?)<\/company_id>[\s\S]*?<companyname>([\s\S]*?)<\/companyname>[\s\S]*?<\/Table>/gi;
    let m;
    while ((m = tableRegex.exec(xml)) !== null) {
      const code = decodeHtmlEntities(m[1]);
      const name = decodeHtmlEntities(m[2]);
      if (code && name) list.push({ code, name });
    }
    return list;
  }

  if (regId === "MAASHITLA") {
    const merged = [];
    const seen = new Set();

    try {
      const dirRes = await fetch("https://api.maashitla.com/api/company-directory", { headers: DEFAULT_HEADERS });
      if (dirRes.ok) {
        const dirJson = await dirRes.json();
        const dirList = Array.isArray(dirJson?.companies) ? dirJson.companies : [];
        dirList.forEach(item => {
          if (item?.company_slug && item?.company_name) {
            const key = normalizeCompanyName(item.company_name);
            seen.add(key);
            merged.push({
              code: String(item.company_slug),
              name: String(item.company_name),
              source: "directory"
            });
          }
        });
      }
    } catch (_) {}

    try {
      const legRes = await fetch("https://api.maashitla.com/api/public-issue/companies", { headers: DEFAULT_HEADERS });
      if (legRes.ok) {
        const arr = await legRes.json();
        if (Array.isArray(arr)) {
          arr.forEach(item => {
            if (item?.company_name) {
              const key = normalizeCompanyName(item.company_name);
              if (!seen.has(key)) {
                seen.add(key);
                merged.push({
                  code: String(item.company_name),
                  companyId: item.company_id,
                  name: String(item.company_name),
                  source: "legacy"
                });
              }
            }
          });
        }
      }
    } catch (_) {}

    return merged;
  }

  if (regId === "SKYLINE") {
    const res = await fetch("https://www.skylinerta.com/ipo.php", { headers: DEFAULT_HEADERS });
    if (!res.ok) throw new Error(`Skyline HTTP ${res.status}`);
    const html = await res.text();
    return parseSelectOptions(html, /<select[^>]*name\s*=\s*["']company["'][\s\S]*?<\/select>/i);
  }

  if (regId === "SATELLITE") {
    const res = await fetch("https://www.satellitecorporate.com/ipo-query.php", { headers: DEFAULT_HEADERS });
    if (!res.ok) throw new Error(`Satellite HTTP ${res.status}`);
    const html = await res.text();
    return parseSelectOptions(html, /<select[^>]*name\s*=\s*["']company["'][\s\S]*?<\/select>/i);
  }

  if (regId === "PURVA") {
    const res = await fetch("https://www.purvashare.com/investor-service/ipo-query", { headers: DEFAULT_HEADERS });
    if (!res.ok) throw new Error(`Purva HTTP ${res.status}`);
    const html = await res.text();
    return parseSelectOptions(html, /<select[^>]*name\s*=\s*["']company_id["'][\s\S]*?<\/select>/i);
  }

  if (regId === "ABHIPRA") {
    try {
      const apiRes = await fetch("https://www.abhipra.com/ipo-status-api", {
        headers: { ...DEFAULT_HEADERS, "Referer": "https://www.abhipra.com/ipo-status" }
      });
      if (apiRes.ok) {
        const json = await apiRes.json();
        if (json?.success && Array.isArray(json.companies)) {
          return json.companies
            .filter(c => c?.allotmentFileName && c?.issuerCompanyName)
            .map(c => ({ code: String(c.allotmentFileName), name: String(c.issuerCompanyName) }));
        }
      }
    } catch (_) {}
    const res = await fetch("https://www.abhipra.com/ipo-status", { headers: DEFAULT_HEADERS });
    if (!res.ok) throw new Error(`Abhipra HTTP ${res.status}`);
    const html = await res.text();
    return parseSelectOptions(html, /<select[^>]*id\s*=\s*["']company-select["'][\s\S]*?<\/select>/i);
  }

  if (regId === "ACCURATE") {
    const res = await fetch("https://www.accuratesecurities.com/ipo-details.php", { headers: DEFAULT_HEADERS });
    if (!res.ok) throw new Error(`Accurate HTTP ${res.status}`);
    const html = await res.text();
    return parseSelectOptions(html, /<select[^>]*name\s*=\s*["']company["'][\s\S]*?<\/select>/i);
  }

  if (regId === "MAS") {
    const res = await fetch("https://www.masserv.com/opt.asp", { headers: DEFAULT_HEADERS });
    if (!res.ok) throw new Error(`MAS HTTP ${res.status}`);
    const html = (await res.text()).replace(/<!--[\s\S]*?-->/g, " ");
    const list = [];
    const seen = new Set();
    const blockRegex = /IPO\s*[-–:]\s*([^\r\n<]+?)\s*ALLOTMENT\s*STATUS[\s\S]{0,1200}?href\s*=\s*["']?([^"'\s>]*asearch[^"'\s>]*\.asp)["']?/gi;
    let m;
    while ((m = blockRegex.exec(html)) !== null) {
      const name = decodeHtmlEntities(m[1]);
      const searchPage = m[2].replace(/^\/+/, "");
      const key = `${searchPage}::${normalizeCompanyName(name)}`;
      if (name && searchPage && !seen.has(key)) {
        seen.add(key);
        list.push({ code: searchPage, name });
      }
    }
    return list;
  }

  return [];
}

function parseShareCount(raw) {
  const txt = String(raw ?? "").trim();
  if (!txt || /non[-\s]*allot|not\s*allot|^nil$|^na$/i.test(txt)) return 0;
  const n = parseInt(txt.replace(/,/g, ""), 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function noRecordAllotmentResult(holderName = "") {
  return {
    status: "NO_RECORD",
    sharesAllotted: 0,
    sharesApplied: 0,
    ...(holderName ? { holderName } : {}),
    resultText: "No Record Found (Not Applied)"
  };
}

function extractAppliedSharesFromText(cleanText, excludedMatchStr = "") {
  const safeText = excludedMatchStr ? String(cleanText || "").replace(excludedMatchStr, " ") : String(cleanText || "");
  const m = safeText.match(/(?:Shares\s*Applied|Applied\s*Shares|No\.?\s*of\s*Shares\s*Applied|Shares\s*Bid|Applied)\D{0,25}(\d[\d,]*)/i);
  return m ? (parseInt(m[1].replace(/,/g, ""), 10) || 0) : 0;
}

function summarizeBidRows(rows, mapRow) {
  let totalAllotted = 0;
  let totalApplied = 0;
  let holderName = "";
  const bidParts = [];

  rows.forEach((rec, idx) => {
    const mapped = mapRow(rec) || {};
    const allotted = parseShareCount(mapped.allotted);
    const applied = parseShareCount(mapped.applied);
    if (!holderName && mapped.name) holderName = String(mapped.name).trim();
    totalAllotted += allotted;
    totalApplied += applied;
    if (rows.length > 1) {
      if (allotted > 0) {
        bidParts.push(`Bid ${idx + 1}: ${allotted} shares allotted${applied > 0 ? ` (Applied: ${applied})` : ""}`);
      } else {
        bidParts.push(`Bid ${idx + 1}: Not Allotted${applied > 0 ? ` (Applied: ${applied})` : ""}`);
      }
    }
  });

  if (totalAllotted > 0) {
    return {
      status: "ALLOTTED",
      sharesAllotted: totalAllotted,
      sharesApplied: totalApplied,
      holderName,
      resultText: rows.length > 1
        ? bidParts.join(" | ")
        : `Allotted: ${totalAllotted} shares${totalApplied > 0 ? ` (Applied: ${totalApplied})` : ""}`
    };
  }
  return {
    status: "NO_SHARES",
    sharesAllotted: 0,
    sharesApplied: totalApplied,
    holderName,
    resultText: rows.length > 1
      ? bidParts.join(" | ")
      : (totalApplied > 0 ? `Not Allotted (Applied: ${totalApplied} shares)` : "Not Allotted")
  };
}

function extractXmlTag(xml, tag) {
  const m = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)<\\/${tag}>`, "i"));
  return m ? decodeHtmlEntities(m[1]) : "";
}

function extractSetCookieList(headers) {
  if (typeof headers.getSetCookie === "function") {
    return headers.getSetCookie();
  }
  const raw = headers.get("set-cookie") || "";
  if (!raw) return [];
  return raw.split(/,(?=[^;]+=[^;]+)/).map(s => s.trim()).filter(Boolean);
}

function mergeCookiesIntoJar(jar, headers) {
  extractSetCookieList(headers).forEach(c => {
    const eq = c.indexOf("=");
    const semi = c.indexOf(";");
    if (eq > 0) {
      const k = c.slice(0, eq).trim();
      const v = c.slice(eq + 1, semi > eq ? semi : undefined).trim();
      if (k && v) jar[k] = v;
    }
  });
}

function serializeCookieJar(jar) {
  return Object.entries(jar).map(([k, v]) => `${k}=${v}`).join("; ");
}

function extractSetCookieHeader(headers) {
  return extractSetCookieList(headers).map(c => c.split(";")[0].trim()).filter(Boolean).join("; ");
}

function parseBigshareAllotmentResponse(d) {
  if (!d || typeof d !== "object") {
    throw new Error("Empty Bigshare response");
  }

  const statusUpper = String(d.Status || "").trim().toUpperCase();
  const dpidStr = String(d.DPID || "").trim();
  const msgStr = String(d.Message || "").trim();

  if (statusUpper === "RATELIMIT" || statusUpper === "WARMING") {
    const err = new Error(msgStr || `Bigshare busy (${statusUpper})`);
    err.rateLimited = true;
    err.retryAfter = statusUpper === "RATELIMIT" ? 6 : 4;
    throw err;
  }

  const isExplicitNotFound =
    statusUpper === "NOTFOUND" ||
    statusUpper === "NOT FOUND" ||
    /no\s*data\s*found/i.test(dpidStr) ||
    /no\s*data\s*found|no\s*record/i.test(msgStr);

  if (isExplicitNotFound) {
    return noRecordAllotmentResult();
  }

  if (/please\s*enter\s*valid/i.test(dpidStr)) {
    throw new Error(dpidStr);
  }

  const rawRecords = Array.isArray(d.Records) && d.Records.length > 0 ? d.Records : [];
  const hasAppFields = Boolean(
    String(d.APPLICATION_NO || "").trim() ||
    String(d.APPLIED ?? d.Applied ?? "").trim() ||
    String(d.ALLOTED ?? d.Alloted ?? "").trim()
  );
  const isOk =
    statusUpper === "OK" ||
    statusUpper === "FOUND" ||
    Number(d.MatchCount) > 0 ||
    rawRecords.length > 0 ||
    hasAppFields;

  if (!isOk) {
    throw new Error(msgStr || dpidStr || `Unexpected Bigshare status: ${statusUpper || "UNKNOWN"}`);
  }

  const records = rawRecords.length > 0 ? rawRecords : [d];
  return summarizeBidRows(records, rec => ({
    allotted: rec.ALLOTED ?? rec.Alloted ?? rec.allotted,
    applied: rec.APPLIED ?? rec.Applied ?? rec.applied,
    name: rec.Name || d.Name || ""
  }));
}

async function queryRegistrarSinglePan(regId, companyItem, pan) {
  // 1. BIGSHARE
  if (regId === "BIGSHARE") {
    const res = await fetch("https://ipo.bigshareonline.com/Data.aspx/FetchIpodetails", {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Origin": "https://ipo.bigshareonline.com",
        "Referer": "https://ipo.bigshareonline.com/IPO_Status.html",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify({
        Applicationno: "",
        Company: String(companyItem.code),
        SelectionType: "PN",
        PanNo: pan,
        txtcsdl: "",
        txtDPID: "",
        txtClId: "",
        ddlType: "0",
        lang: "en"
      })
    });
    if (res.status === 429 || res.status === 503) {
      const waitSec = parseInt(res.headers.get("Retry-After") || "5", 10) || 5;
      const err = new Error(`Bigshare rate limited (HTTP ${res.status})`);
      err.rateLimited = true;
      err.retryAfter = Math.min(Math.max(waitSec, 2), 15);
      throw err;
    }
    if (!res.ok) throw new Error(`Bigshare API HTTP ${res.status}`);
    const json = await res.json();
    return parseBigshareAllotmentResponse(json?.d);
  }

  // 2. MUFG INTIME (Link Intime)
  if (regId === "MUFG") {
    const res = await fetch("https://in.mpms.mufg.com/Initial_Offer/IPO.aspx/SearchOnPan", {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json; charset=utf-8",
        "Referer": "https://in.mpms.mufg.com/Initial_Offer/public-issues.html",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify({
        clientid: String(companyItem.code),
        PAN: pan,
        IFSC: "",
        CHKVAL: "1",
        token: ""
      })
    });
    if (!res.ok) throw new Error(`MUFG API HTTP ${res.status}`);
    const json = await res.json();
    const xml = String(json?.d || "");

    const tables = xml.match(/<Table>[\s\S]*?<\/Table>/gi) || [];
    if (tables.length === 0) {
      return noRecordAllotmentResult();
    }

    return summarizeBidRows(tables, tbl => ({
      allotted: extractXmlTag(tbl, "ALLOT"),
      applied: extractXmlTag(tbl, "SHARES"),
      name: extractXmlTag(tbl, "NAME1")
    }));
  }

  // 3. MAASHITLA SECURITIES
  if (regId === "MAASHITLA") {
    const codeStr = String(companyItem.code || "");
    const isDirectorySlug = companyItem.source === "directory" || (!/\s/.test(codeStr) && /^[a-z0-9\-]+$/.test(codeStr));

    if (isDirectorySlug) {
      const checkUrl = `https://pnjbvxj6md.execute-api.ap-south-1.amazonaws.com/prod/check/${encodeURIComponent(codeStr)}?pan=${encodeURIComponent(pan)}`;
      const res = await fetch(checkUrl, {
        headers: {
          ...DEFAULT_HEADERS,
          "Origin": "https://maashitla.com",
          "Referer": "https://maashitla.com/"
        }
      });
      if (res.status === 404) {
        return noRecordAllotmentResult();
      }
      if (!res.ok) throw new Error(`Maashitla AWS API HTTP ${res.status}`);
      const data = await res.json().catch(() => null);
      if (!data || data.name == null) {
        return noRecordAllotmentResult();
      }
      return summarizeBidRows([data], d => ({
        allotted: d?.shares_allotted ?? 0,
        applied: d?.shares_applied ?? 0,
        name: d?.name ?? ""
      }));
    }

    const queryUrl = `https://api.maashitla.com/api/public-issue/search?company_name=${encodeURIComponent(codeStr)}&pan=${encodeURIComponent(pan)}`;
    const res = await fetch(queryUrl, { headers: DEFAULT_HEADERS });
    if (res.status === 404) {
      return noRecordAllotmentResult();
    }
    if (!res.ok) throw new Error(`Maashitla API HTTP ${res.status}`);
    const data = await res.json();
    return summarizeBidRows([data], d => ({
      allotted: d?.shares_allotted ?? 0,
      applied: d?.shares_applied ?? 0,
      name: d?.name ?? ""
    }));
  }

  // 4. SKYLINE FINANCIAL SERVICES
  if (regId === "SKYLINE") {
    const s1 = await fetch("https://www.skylinerta.com/display_application.php", {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/x-www-form-urlencoded",
        "Referer": "https://www.skylinerta.com/ipo.php"
      },
      body: `company=${encodeURIComponent(companyItem.code)}`
    });
    const cookieHeader = extractSetCookieHeader(s1.headers);
    const html1 = await s1.text();
    const csrfMatch = html1.match(/name\s*=\s*["']csrf_token["'][^>]*value\s*=\s*["']([^"']+)["']/i)
      || html1.match(/value\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']csrf_token["']/i);
    const csrf = csrfMatch ? csrfMatch[1] : "";

    const postParams = new URLSearchParams({
      csrf_token: csrf,
      company: String(companyItem.code),
      action: "search",
      client_id: "",
      application_no: "",
      pan: pan
    });

    const s2 = await fetch("https://www.skylinerta.com/display_application.php", {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/x-www-form-urlencoded",
        "Referer": "https://www.skylinerta.com/display_application.php",
        ...(cookieHeader ? { "Cookie": cookieHeader } : {})
      },
      body: postParams.toString()
    });
    if (!s2.ok) throw new Error(`Skyline HTTP ${s2.status}`);
    const html2 = await s2.text();
    const cleanText = decodeHtmlEntities(html2);

    if (/no record found|could not find any application|not found/i.test(cleanText)) {
      return noRecordAllotmentResult();
    }

    const allottedMatch = cleanText.match(/(?:Shares\s*Allotted|Allotted\s*Shares|Allotted)\s*[:\-]?\s*(\d[\d,]*)/i);
    if (allottedMatch) {
      const shares = parseInt(allottedMatch[1].replace(/,/g, ""), 10) || 0;
      const applied = extractAppliedSharesFromText(cleanText, allottedMatch[0]);
      return summarizeBidRows([{ allotted: shares, applied }], r => r);
    }

    return {
      status: "PORTAL_CHECK_REQUIRED",
      sharesAllotted: 0,
      resultText: "Check directly on Skyline portal"
    };
  }

  // 5. SATELLITE CORPORATE SERVICES
  if (regId === "SATELLITE") {
    const satUrl = `https://www.satellitecorporate.com/mainAjax.php?action=search_applicant&data_search=pan_no&company=${encodeURIComponent(companyItem.code)}&search_no=${encodeURIComponent(pan)}`;
    const res = await fetch(satUrl, {
      headers: {
        ...DEFAULT_HEADERS,
        "Referer": "https://www.satellitecorporate.com/ipo-query.php",
        "X-Requested-With": "XMLHttpRequest"
      }
    });
    if (!res.ok) throw new Error(`Satellite HTTP ${res.status}`);
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch (_) {}

    if (json && json.status === "success") {
      const details = json.applicantDetails;
      if (!details || (Array.isArray(details) && details.length === 0)) {
        return noRecordAllotmentResult();
      }
      const rows = Array.isArray(details) ? details : [details];
      return summarizeBidRows(rows, d => ({
        allotted: d?.shared_allotted ?? d?.shares_allotted ?? d?.allotted_shares ?? d?.allotted ?? 0,
        applied: d?.shares_applied ?? d?.applied_shares ?? 0,
        name: d?.applicant_name ?? d?.name ?? ""
      }));
    }

    const flatText = decodeHtmlEntities(json ? JSON.stringify(json) : text);
    if (/no record|not found|invalid/i.test(flatText) && !/(?:allotted|shared_allotted)\D{0,15}[1-9]/i.test(flatText)) {
      return noRecordAllotmentResult();
    }
    const sharesMatch = flatText.match(/(?:shared_allotted|shares_allotted|allotted|allot_shares|alloted)\D{0,15}(\d[\d,]*)/i);
    if (sharesMatch) {
      const shares = parseInt(sharesMatch[1].replace(/,/g, ""), 10) || 0;
      const applied = extractAppliedSharesFromText(flatText, sharesMatch[0]);
      return summarizeBidRows([{ allotted: shares, applied }], r => r);
    }
    return { status: "PORTAL_CHECK_REQUIRED", sharesAllotted: 0, resultText: "Check directly on Satellite portal" };
  }

  // 6. KFINTECH (ipostatus.kfintech.com — Official AWS Prod Query API)
  if (regId === "KFIN") {
    const res = await fetch("https://0uz601ms56.execute-api.ap-south-1.amazonaws.com/prod/api/query?type=pan", {
      method: "GET",
      headers: {
        ...DEFAULT_HEADERS,
        "Origin": "https://ipostatus.kfintech.com",
        "Referer": "https://ipostatus.kfintech.com/",
        "reqparam": pan,
        "client_id": String(companyItem.code)
      }
    });

    if (res.status === 404) {
      return noRecordAllotmentResult();
    }

    if (!res.ok) throw new Error(`KFintech API HTTP ${res.status}`);
    const json = await res.json();
    const rows = Array.isArray(json?.data) ? json.data : [];
    if (rows.length === 0) {
      return noRecordAllotmentResult();
    }

    return summarizeBidRows(rows, rec => ({
      allotted: rec?.All_Shares ?? 0,
      applied: rec?.App_Shares ?? 0,
      name: rec?.Name ?? ""
    }));
  }

  // 7. PURVA SHAREGISTRY (purvashare.com — Django CSRF + PRG Cookie Flow, No Captcha)
  if (regId === "PURVA") {
    const purvaUrl = "https://www.purvashare.com/investor-service/ipo-query";
    const jar = {};

    const gRes = await fetch(purvaUrl, {
      method: "GET",
      headers: {
        ...DEFAULT_HEADERS,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
      }
    });
    if (!gRes.ok) throw new Error(`Purva GET HTTP ${gRes.status}`);
    mergeCookiesIntoJar(jar, gRes.headers);
    const html1 = await gRes.text();

    const csrfMatch = html1.match(/name\s*=\s*["']csrfmiddlewaretoken["'][^>]*value\s*=\s*["']([^"']+)["']/i)
      || html1.match(/value\s*=\s*["']([^"']+)["'][^>]*name\s*=\s*["']csrfmiddlewaretoken["']/i);
    const csrfToken = csrfMatch ? csrfMatch[1] : "";
    if (!csrfToken) throw new Error("Purva CSRF token missing");

    const formBody = new URLSearchParams({
      csrfmiddlewaretoken: csrfToken,
      company_id: String(companyItem.code),
      applicationNumber: "",
      panNumber: pan
    });

    const pRes = await fetch(purvaUrl, {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/x-www-form-urlencoded",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Origin": "https://www.purvashare.com",
        "Referer": purvaUrl,
        ...(serializeCookieJar(jar) ? { "Cookie": serializeCookieJar(jar) } : {})
      },
      body: formBody.toString(),
      redirect: "manual"
    });
    mergeCookiesIntoJar(jar, pRes.headers);

    let resultHtml = "";
    if (pRes.status >= 300 && pRes.status < 400) {
      const loc = pRes.headers.get("location") || purvaUrl;
      const nextUrl = loc.startsWith("http") ? loc : `https://www.purvashare.com${loc.startsWith("/") ? "" : "/"}${loc}`;
      const rRes = await fetch(nextUrl, {
        method: "GET",
        headers: {
          ...DEFAULT_HEADERS,
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "Referer": purvaUrl,
          ...(serializeCookieJar(jar) ? { "Cookie": serializeCookieJar(jar) } : {})
        }
      });
      if (!rRes.ok) throw new Error(`Purva result GET HTTP ${rRes.status}`);
      resultHtml = await rRes.text();
    } else if (pRes.ok) {
      resultHtml = await pRes.text();
    } else {
      throw new Error(`Purva POST HTTP ${pRes.status}`);
    }

    // Strip styles and scripts before text inspection
    const strippedHtml = resultHtml
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<script[\s\S]*?<\/script>/gi, " ");

    const msgMatch = strippedHtml.match(/<div[^>]*class\s*=\s*["'][^"']*notification-message[^"']*["'][^>]*>([\s\S]*?)<\/div>/i);
    const notifText = msgMatch ? decodeHtmlEntities(msgMatch[1]) : "";
    const mainMatch = strippedHtml.match(/<main[\s\S]*?<\/main>/i);
    const mainNoForm = (mainMatch ? mainMatch[0] : strippedHtml).replace(/<form[\s\S]*?<\/form>/gi, " ");
    const cleanMainText = decodeHtmlEntities(mainNoForm);
    const combinedText = `${notifText} ${cleanMainText}`.trim();

    if (/no record found|record not found|please re-check/i.test(combinedText)) {
      return noRecordAllotmentResult();
    }

    if (/no shares? allotted|not allotted/i.test(combinedText)) {
      const applied = extractAppliedSharesFromText(combinedText);
      return summarizeBidRows([{ allotted: 0, applied }], r => r);
    }

    const allottedMatch = combinedText.match(/(?:Shares\s*Allotted|Allotted\s*Shares|Allotment\s*Status\s*[:\-]?|Allotted)\D{0,25}(\d[\d,]*)/i)
      || combinedText.match(/(\d[\d,]*)\s*shares?\s*allotted/i);
    if (allottedMatch) {
      const shares = parseInt(allottedMatch[1].replace(/,/g, ""), 10) || 0;
      const applied = extractAppliedSharesFromText(combinedText, allottedMatch[0]);
      return summarizeBidRows([{ allotted: shares, applied }], r => r);
    }

    return {
      status: "PORTAL_CHECK_REQUIRED",
      sharesAllotted: 0,
      resultText: notifText || "Check directly on Purva Sharegistry portal"
    };
  }

  // 8. ABHIPRA CAPITAL LIMITED (abhipra.com/ipo-status — Official JSON API, No Captcha)
  if (regId === "ABHIPRA") {
    const res = await fetch("https://www.abhipra.com/ipo-status-api", {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json",
        "Origin": "https://www.abhipra.com",
        "Referer": "https://www.abhipra.com/ipo-status"
      },
      body: JSON.stringify({
        allotmentFileName: String(companyItem.code),
        searchType: "pan",
        searchValue: pan
      })
    });
    if (!res.ok) throw new Error(`Abhipra API HTTP ${res.status}`);
    const data = await res.json();
    if (!data?.success) throw new Error(data?.error || "Abhipra API error");
    const rows = Array.isArray(data.records) ? data.records : [];
    if (!data.found || rows.length === 0) {
      return noRecordAllotmentResult();
    }
    return summarizeBidRows(rows, rec => ({
      allotted: rec?.sharesAllotted ?? 0,
      applied: rec?.sharesApplied ?? 0,
      name: rec?.applicantName ?? ""
    }));
  }

  // 9. ACCURATE SECURITIES (accuratesecurities.com — Official JSON API, No Captcha)
  if (regId === "ACCURATE") {
    const res = await fetch("https://beta.accurateai.in/check-allotment", {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/json",
        "Origin": "https://www.accuratesecurities.com",
        "Referer": "https://www.accuratesecurities.com/ipo-details.php"
      },
      body: JSON.stringify({
        company: String(companyItem.code || "1"),
        type: "1",
        number: pan
      })
    });
    if (!res.ok) throw new Error(`Accurate API HTTP ${res.status}`);
    const data = await res.json();
    const rows = Array.isArray(data?.message) ? data.message : [];
    if (String(data?.status) !== "true" || rows.length === 0) {
      return noRecordAllotmentResult();
    }
    return summarizeBidRows(rows, rec => ({
      allotted: rec?.allottedShares ?? 0,
      applied: rec?.appliedShares ?? 0,
      name: rec?.clientName ?? ""
    }));
  }

  // 10. MAS SERVICES LTD (masserv.com/opt.asp — Direct ASP Form Flow, No Captcha)
  if (regId === "MAS") {
    const rawPage = String(companyItem.code || "asearch.asp").replace(/^\/+/, "");
    const searchPage = /^[\w\-./]+\.asp$/i.test(rawPage) ? rawPage : "asearch.asp";
    const formUrl = `https://www.masserv.com/${searchPage}`;
    const gRes = await fetch(formUrl, { headers: DEFAULT_HEADERS });
    if (!gRes.ok) throw new Error(`MAS GET HTTP ${gRes.status}`);
    const cookieHeader = extractSetCookieHeader(gRes.headers);
    const formHtml = await gRes.text();

    const actMatch = formHtml.match(/<form[^>]*action\s*=\s*["']?([^\s"'>]+\.asp)/i);
    const actionFile = actMatch ? actMatch[1].replace(/^\/+/, "") : (searchPage.includes("ipo_") ? "ipo_search1.asp" : "search1.asp");
    const postUrl = /^[\w\-./]+\.asp$/i.test(actionFile) ? `https://www.masserv.com/${actionFile}` : "https://www.masserv.com/search1.asp";

    const formBody = new URLSearchParams({ texthn: pan, DtLogin: "Search" });
    const pRes = await fetch(postUrl, {
      method: "POST",
      headers: {
        ...DEFAULT_HEADERS,
        "Content-Type": "application/x-www-form-urlencoded",
        "Origin": "https://www.masserv.com",
        "Referer": formUrl,
        ...(cookieHeader ? { "Cookie": cookieHeader } : {})
      },
      body: formBody.toString()
    });
    if (!pRes.ok) throw new Error(`MAS POST HTTP ${pRes.status}`);
    const resultHtml = (await pRes.text()).replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ");
    const cleanText = decodeHtmlEntities(resultHtml);

    if (/pan\s*no\.?\s*entered\s*by\s*you\s*is\s*not\s*correct|no\s*record|not\s*found|invalid\s*pan|please\s*check\s*the\s*pan/i.test(cleanText)) {
      return noRecordAllotmentResult();
    }
    const allottedMatch = cleanText.match(/(?:Shares\s*Allotted|Allotted\s*Shares|No\.?\s*of\s*Shares\s*Allotted|Alloted)\D{0,30}(\d[\d,]*)/i);
    if (allottedMatch) {
      const shares = parseInt(allottedMatch[1].replace(/,/g, ""), 10) || 0;
      const applied = extractAppliedSharesFromText(cleanText, allottedMatch[0]);
      return summarizeBidRows([{ allotted: shares, applied }], r => r);
    }
    return { status: "PORTAL_CHECK_REQUIRED", sharesAllotted: 0, resultText: "Check directly on MAS Services portal" };
  }

  throw new Error(`Unsupported automated registrar: ${regId}`);
}

// ==========================================================
// SMART MARKET-AWARE SCHEDULE ENGINE (5m Mon-Fri 9:30-17:30 IST)
// ==========================================================

function getIstClock(now = new Date()) {
  const ist = new Date(now.getTime() + IST_OFFSET_MS);
  const yyyy = ist.getUTCFullYear();
  const mm = String(ist.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(ist.getUTCDate()).padStart(2, "0");
  const hh = ist.getUTCHours();
  const mi = ist.getUTCMinutes();
  const dayOfWeek = ist.getUTCDay(); // 0=Sun, 1=Mon ... 5=Fri, 6=Sat
  const minutesOfDay = hh * 60 + mi;
  const isWeekday = dayOfWeek >= 1 && dayOfWeek <= 5;
  const isMarketHours = isWeekday && minutesOfDay >= MARKET_OPEN_MINUTES_IST && minutesOfDay <= MARKET_CLOSE_MINUTES_IST;

  return {
    todayStr: `${yyyy}-${mm}-${dd}`,
    timeStr: `${String(hh).padStart(2, "0")}:${String(mi).padStart(2, "0")} IST`,
    dayOfWeek,
    minutesOfDay,
    isWeekday,
    isMarketHours
  };
}

function extractChittorgarhIdFromKey(key) {
  if (!key) return "";
  const match = String(key).match(/\/(\d+)\/?$/);
  if (match) return match[1];
  const anyMatch = String(key).match(/\/(\d+)\//);
  return anyMatch ? anyMatch[1] : "";
}

function getChittorgarhSubscriptionUrl(key) {
  if (!key) return null;
  let clean = String(key).trim();
  if (clean.startsWith("http")) {
    clean = clean.replace("/ipo/", "/ipo_subscription/");
  } else {
    if (!clean.startsWith("/")) clean = "/" + clean;
    if (!clean.startsWith("/ipo_subscription/")) clean = "/ipo_subscription" + clean;
    clean = "https://www.chittorgarh.com" + clean;
  }
  if (!clean.endsWith("/")) clean += "/";
  return clean;
}

function parseChittorgarhSubscriptionHtml(html, preferredTableIndex = 0) {
  if (!html || typeof html !== "string") return null;
  const tables = html.match(/<table[\s\S]*?<\/table>/gi) || [];
  if (tables.length === 0) return null;

  // Prefer a table whose header explicitly has Subscription + Shares Bid / Offered (never Allocation "Size (%)")
  let targetTable = null;
  let offeredColIdx = 2;
  let appliedColIdx = 3;

  const inspectTable = tbl => {
    const firstRowMatch = tbl.match(/<tr[\s\S]*?<\/tr>/i);
    if (!firstRowMatch) return null;
    const hCells = (firstRowMatch[0].match(/<t[hd][\s\S]*?<\/t[hd]>/gi) || []).map(c =>
      decodeHtmlEntities(c).toLowerCase()
    );
    const headerJoined = hCells.join(" ");
    if (!headerJoined.includes("shares bid") && !(headerJoined.includes("subscription") && headerJoined.includes("offered"))) {
      return null;
    }
    const offIdx = hCells.findIndex(h => h.includes("offered"));
    const appIdx = hCells.findIndex(h => h.includes("bid for") || h.includes("applied"));
    return {
      tbl,
      offIdx: offIdx >= 1 ? offIdx : 2,
      appIdx: appIdx >= 1 ? appIdx : 3
    };
  };

  if (tables[preferredTableIndex]) {
    const hit = inspectTable(tables[preferredTableIndex]);
    if (hit) {
      targetTable = hit.tbl;
      offeredColIdx = hit.offIdx;
      appliedColIdx = hit.appIdx;
    }
  }
  if (!targetTable) {
    for (const tbl of tables) {
      const hit = inspectTable(tbl);
      if (hit) {
        targetTable = hit.tbl;
        offeredColIdx = hit.offIdx;
        appliedColIdx = hit.appIdx;
        break;
      }
    }
  }
  if (!targetTable) return null;

  const tbodyMatch = targetTable.match(/<tbody[\s\S]*?>([\s\S]*?)<\/tbody>/i);
  const rowsHtml = (tbodyMatch ? tbodyMatch[1] : targetTable).match(/<tr[\s\S]*?<\/tr>/gi) || [];
  const results = {};

  for (const rowHtml of rowsHtml) {
    const cellsHtml = rowHtml.match(/<t[dh][\s\S]*?<\/t[dh]>/gi) || [];
    if (cellsHtml.length <= Math.max(offeredColIdx, appliedColIdx)) continue;

    const cells = cellsHtml.map((cellHtml, idx) => {
      let txt = decodeHtmlEntities(cellHtml);
      if (txt === "[.]" || txt === "-" || txt === "") txt = "";
      txt = txt.replace(/,/g, "").trim();
      if (idx <= 0) return txt;
      if (txt === "" || txt === "-") return null;
      const num = parseFloat(txt);
      return Number.isFinite(num) ? num : null;
    });

    if (!cells[0]) continue;
    const catName = cells[0].replace(/[\s*]/g, "").toLowerCase();
    let mappedKey = "";

    if (catName.includes("qib")) {
      mappedKey = "QIB";
    } else if (
      catName.includes("bnii") ||
      catName.includes("b-nii") ||
      (catName.includes("10l") && catName.includes(">")) ||
      (catName.includes("above") && catName.includes("10"))
    ) {
      mappedKey = "B-NII";
    } else if (
      catName.includes("snii") ||
      catName.includes("s-nii") ||
      catName.includes("<") ||
      catName.includes("below") ||
      catName.includes("2-10")
    ) {
      mappedKey = "S-NII";
    } else if (
      (catName.includes("nii") || catName.includes("non-institutional") || catName.includes("noninstitutional")) &&
      !catName.includes("bnii") &&
      !catName.includes("snii") &&
      !catName.includes("b-nii") &&
      !catName.includes("s-nii")
    ) {
      mappedKey = "NII";
    } else if (catName.includes("retail") || catName.includes("individual") || catName.includes("rii")) {
      mappedKey = "Retail";
    } else if (catName.includes("employee") || catName === "emp") {
      mappedKey = "Employee";
    } else if (catName.includes("shareholder") || catName.includes("shareholders")) {
      mappedKey = "Shareholder";
    }

    if (mappedKey && (cells[offeredColIdx] !== null || cells[appliedColIdx] !== null)) {
      results[mappedKey] = {
        off: cells[offeredColIdx] || 0,
        app: cells[appliedColIdx] || 0
      };
    }
  }

  return Object.keys(results).length > 0 ? results : null;
}

async function fetchLiveSubscriptionForWorker(chittorgarhKey) {
  const id = extractChittorgarhIdFromKey(chittorgarhKey);
  if (!id) return { data: null, blocked: false };

  let blocked = false;
  try {
    const r1 = await fetch(`https://www.chittorgarh.net/documents/subscription/${id}/subscriptions.html`, {
      headers: DEFAULT_HEADERS,
      signal: AbortSignal.timeout(7000)
    });
    if (r1.status === 403 || r1.status === 429) blocked = true;
    if (r1.ok) {
      const html1 = await r1.text();
      const parsed1 = parseChittorgarhSubscriptionHtml(html1, 0);
      if (parsed1) return { data: parsed1, blocked: false };
    }
  } catch (_) {}

  const subUrl = getChittorgarhSubscriptionUrl(chittorgarhKey);
  if (subUrl) {
    try {
      const r2 = await fetch(subUrl, {
        headers: DEFAULT_HEADERS,
        signal: AbortSignal.timeout(7000)
      });
      if (r2.status === 403 || r2.status === 429) blocked = true;
      if (r2.ok) {
        const html2 = await r2.text();
        if (/just a moment|cf-challenge|attention required/i.test(html2)) {
          blocked = true;
        } else {
          const parsed2 = parseChittorgarhSubscriptionHtml(html2, 1);
          if (parsed2) return { data: parsed2, blocked: false };
        }
      }
    } catch (_) {}
  }

  return { data: null, blocked };
}

function mergeSubscriptionIntoIpo(ipo, liveData) {
  if (!ipo || !liveData || Object.keys(liveData).length === 0) return false;
  if (!Array.isArray(ipo.subShares)) ipo.subShares = [];

  const standardCats = ["QIB", "NII", "B-NII(₹10L+)", "S-NII(₹2-10L)", "Retail", "Employee", "Shareholder"];
  let changed = false;

  standardCats.forEach(catName => {
    if (!ipo.subShares.some(r => r && r.cat === catName)) {
      ipo.subShares.push({ cat: catName, off: 0, app: 0 });
      changed = true;
    }
  });

  const catToKey = {
    "QIB": "QIB",
    "NII": "NII",
    "B-NII(₹10L+)": "B-NII",
    "S-NII(₹2-10L)": "S-NII",
    "Retail": "Retail",
    "Employee": "Employee",
    "Shareholder": "Shareholder"
  };

  for (const row of ipo.subShares) {
    const key = catToKey[row.cat];
    if (!key) continue;

    let newOff = row.off || 0;
    let newApp = row.app || 0;

    if (key === "B-NII" || key === "S-NII" || key === "Employee" || key === "Shareholder") {
      newOff = liveData[key] ? (liveData[key].off || 0) : 0;
      newApp = liveData[key] ? (liveData[key].app || 0) : 0;
    } else if (liveData[key]) {
      newOff = liveData[key].off || 0;
      newApp = liveData[key].app || 0;
    }

    if ((row.off || 0) !== newOff || (row.app || 0) !== newApp) {
      row.off = newOff;
      row.app = newApp;
      changed = true;
    }
  }

  return changed;
}

function selectActiveMarketIpos(dbData, todayStr) {
  const liveSubIpos = [];
  const needsFullSyncIpos = [];

  for (const ipo of Object.values(dbData || {})) {
    if (!ipo || ipo.manualLockAll || !ipo.chittorgarhKey) continue;

    const open = (ipo.openDate || "").trim();
    const close = (ipo.closeDate || "").trim();
    const allot = (ipo.allotmentDate || "").trim();
    const list = (ipo.listingDate || "").trim();

    const isSubWindow = Boolean(open && close && open <= todayStr && todayStr <= close);
    const isAllotToday = Boolean(allot && allot === todayStr);
    const isListToday = Boolean(list && list === todayStr);

    if (isSubWindow && !ipo.manualSub) {
      liveSubIpos.push(ipo);
    }

    const missingCore =
      !ipo.manualIssueInfo &&
      (!ipo.priceBand ||
        ipo.priceBand === "₹-" ||
        !ipo.lotRaw ||
        ipo.lotRaw <= 1 ||
        !ipo.registrarUrl);

    const missingListingPrice =
      !ipo.manualListingInfo && isListToday && !ipo.listingPriceNse && !ipo.listingPriceBse;

    if ((isSubWindow || isAllotToday || isListToday) && (missingCore || missingListingPrice)) {
      needsFullSyncIpos.push(ipo);
    }
  }

  return { liveSubIpos, needsFullSyncIpos };
}

async function dispatchFastGitHubIpoSyncIfIdle(token, minCooldownMs = 4 * 60 * 1000) {
  if (!token) return { dispatched: false, reason: "no_github_pat" };
  try {
    const runsRes = await fetch(
      `https://api.github.com/repos/${OWNER_REPO}/actions/workflows/${WORKFLOW_FILE}/runs?per_page=3`,
      { headers: githubHeaders(token), signal: AbortSignal.timeout(6000) }
    );
    if (runsRes.ok) {
      const runsJson = await runsRes.json();
      const runs = Array.isArray(runsJson.workflow_runs) ? runsJson.workflow_runs : [];
      const activeRun = runs.find(r => r.status === "in_progress" || r.status === "queued");
      if (activeRun) {
        return { dispatched: false, reason: "workflow_already_running", runId: activeRun.id };
      }
      const latestRun = runs[0];
      if (latestRun && latestRun.created_at) {
        const ageMs = Date.now() - new Date(latestRun.created_at).getTime();
        if (ageMs < minCooldownMs) {
          return { dispatched: false, reason: "recent_run_cooldown" };
        }
      }
    }

    const disRes = await fetch(
      `https://api.github.com/repos/${OWNER_REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
      {
        method: "POST",
        headers: githubHeaders(token),
        body: JSON.stringify({ ref: "main", inputs: { sync_mode: "ipos" } }),
        signal: AbortSignal.timeout(6000)
      }
    );
    return { dispatched: disRes.status === 204 || disRes.ok, status: disRes.status };
  } catch (err) {
    return { dispatched: false, reason: err.message };
  }
}

const MAX_JSONBIN_BYTES = 90000;

function byteLengthUtf8(str) {
  return new TextEncoder().encode(String(str || "")).length;
}

function decodeUtf8Base64(b64) {
  const clean = String(b64 || "").replace(/\s+/g, "");
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

function encodeUtf8Base64(str) {
  const bytes = new TextEncoder().encode(String(str || ""));
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function sortIpoIdsForJsonBin(dbData) {
  return Object.keys(dbData || {}).sort((a, b) => {
    const ia = dbData[a] || {};
    const ib = dbData[b] || {};
    const priority = (x) => {
      const hasOpen = x.openDate && x.openDate !== "N/A";
      const hasList = x.listingDate && x.listingDate !== "N/A";
      const isOut = Boolean(x.isAllotmentOut);
      return (!isOut || !hasList || !hasOpen) ? 2 : 1;
    };
    const pa = priority(ia);
    const pb = priority(ib);
    if (pa !== pb) return pb - pa;
    const da = String(ia.openDate || ia.closeDate || ia.listingDate || ia.lastUpdated || "");
    const db = String(ib.openDate || ib.closeDate || ib.listingDate || ib.lastUpdated || "");
    return db.localeCompare(da);
  });
}

function fitJsonBinPayload(dbData, envelopeExtras = {}, maxBytes = MAX_JSONBIN_BYTES) {
  const build = (iposObj) => ({
    ...envelopeExtras,
    ipos: iposObj,
    updatedAt: new Date().toISOString()
  });
  const fits = (obj) => byteLengthUtf8(JSON.stringify(obj)) <= maxBytes;

  const working = {};
  for (const [k, v] of Object.entries(dbData || {})) {
    if (v && typeof v === "object") working[k] = { ...v };
  }

  let candidate = build(working);
  if (fits(candidate)) return { payload: candidate, compacted: false, tier: 0 };

  // Tier 1: Omit default false manual* flags & null/empty strings
  for (const id of Object.keys(working)) {
    const o = working[id];
    for (const k of Object.keys(o)) {
      if (o[k] === null || o[k] === undefined || o[k] === "" || (k.startsWith("manual") && o[k] === false)) {
        delete o[k];
      }
    }
  }
  candidate = build(working);
  if (fits(candidate)) return { payload: candidate, compacted: true, tier: 1 };

  // Tier 2: Trim long 'about' summaries to <= 160 chars (full about remains in GitHub ipo-data.json)
  const prioritized = sortIpoIdsForJsonBin(working);
  for (let i = prioritized.length - 1; i >= 0; i--) {
    const o = working[prioritized[i]];
    if (typeof o.about === "string" && o.about.length > 160) {
      o.about = o.about.slice(0, 157).trim() + "...";
      candidate = build(working);
      if (fits(candidate)) return { payload: candidate, compacted: true, tier: 2 };
    }
  }

  // Tier 3: Strip bulky archival tables on oldest listed IPOs
  for (let i = prioritized.length - 1; i >= 0; i--) {
    const o = working[prioritized[i]];
    for (const heavyKey of ["about", "subApps", "customLots", "fin", "valuation"]) {
      delete o[heavyKey];
    }
    candidate = build(working);
    if (fits(candidate)) return { payload: candidate, compacted: true, tier: 3 };
  }

  // Tier 4: Retain active & most recent IPOs within JSONBin size limit (full archive stays in GitHub)
  while (prioritized.length > 1) {
    const oldestId = prioritized.pop();
    delete working[oldestId];
    candidate = build(working);
    if (fits(candidate)) return { payload: candidate, compacted: true, tier: 4 };
  }

  return { payload: build(working), compacted: true, tier: 4 };
}

function mergeIpoRecords(fullRec = {}, cloudRec = {}) {
  if (!fullRec || typeof fullRec !== "object") return cloudRec;
  if (!cloudRec || typeof cloudRec !== "object") return fullRec;

  const fullMs = fullRec.lastUpdated ? new Date(fullRec.lastUpdated).getTime() : 0;
  const cloudMs = cloudRec.lastUpdated ? new Date(cloudRec.lastUpdated).getTime() : 0;
  const merged = (cloudMs > fullMs) ? { ...fullRec, ...cloudRec } : { ...cloudRec, ...fullRec };

  // Never downgrade full 'about' or archival sub-tables with compacted JSONBin summaries/omissions
  if (fullRec.about && (!cloudRec.about || (typeof cloudRec.about === "string" && cloudRec.about.endsWith("...") && fullRec.about.length > cloudRec.about.length))) {
    merged.about = fullRec.about;
  }
  for (const key of ["fin", "valuation", "customLots", "subApps", "subShares", "reservation"]) {
    if (fullRec[key] !== undefined && (cloudRec[key] === undefined || cloudRec[key] === null)) {
      merged[key] = fullRec[key];
    }
  }
  if (fullMs && cloudMs > fullMs && Array.isArray(cloudRec.subShares)) {
    merged.subShares = cloudRec.subShares;
  }
  if (fullMs && cloudMs > fullMs && Array.isArray(cloudRec.subApps)) {
    merged.subApps = cloudRec.subApps;
  }
  return merged;
}

function mergeGitHubAndJsonBin(githubIpos = {}, jsonbinIpos = {}, { allowJsonBinOnlyKeys = true } = {}) {
  const merged = {};
  for (const [id, rec] of Object.entries(githubIpos || {})) {
    merged[id] = mergeIpoRecords(rec, jsonbinIpos ? jsonbinIpos[id] : null);
  }
  if (allowJsonBinOnlyKeys && jsonbinIpos) {
    for (const [id, rec] of Object.entries(jsonbinIpos)) {
      if (!merged[id] && rec && typeof rec === "object") {
        merged[id] = rec;
      }
    }
  }
  return merged;
}

async function readGitHubIpoData(env) {
  const token = (env.GITHUB_PAT || "").trim();
  if (!token) return { ok: false, status: 0, reason: "missing_github_pat" };

  try {
    const res = await fetch(
      `https://api.github.com/repos/${OWNER_REPO}/contents/ipo-data.json?ref=main&_t=${Date.now()}`,
      {
        headers: githubHeaders(token),
        signal: AbortSignal.timeout(7000)
      }
    );
    if (res.status === 404) {
      return { ok: true, ipos: {}, sha: null };
    }
    if (!res.ok) {
      return { ok: false, status: res.status, reason: `github_read_http_${res.status}` };
    }
    const meta = await res.json();
    let rawContent = "";
    if (meta && meta.content) {
      rawContent = decodeUtf8Base64(meta.content);
    } else if (meta && meta.sha) {
      const blobRes = await fetch(
        `https://api.github.com/repos/${OWNER_REPO}/git/blobs/${meta.sha}`,
        { headers: githubHeaders(token), signal: AbortSignal.timeout(7000) }
      );
      if (!blobRes.ok) {
        return { ok: false, status: blobRes.status, reason: `github_blob_http_${blobRes.status}` };
      }
      const blobJson = await blobRes.json();
      rawContent = decodeUtf8Base64(blobJson.content);
    }
    const parsed = rawContent ? JSON.parse(rawContent) : {};
    const ipos = (parsed && parsed.ipos && typeof parsed.ipos === "object") ? parsed.ipos : parsed;
    if (!ipos || typeof ipos !== "object") {
      return { ok: false, status: 502, reason: "invalid_github_ipo_json" };
    }
    return { ok: true, ipos, sha: meta.sha || null };
  } catch (err) {
    return { ok: false, status: 502, reason: err.message || "github_read_error" };
  }
}

async function writeGitHubIpoData(env, dbData, commitMessage, expectedSha = null) {
  const token = (env.GITHUB_PAT || "").trim();
  if (!token) return { ok: false, status: 0, reason: "missing_github_pat" };

  const body = {
    message: commitMessage || "Admin panel update ipo-data.json",
    content: encodeUtf8Base64(JSON.stringify(dbData, null, 2)),
    branch: "main"
  };
  if (expectedSha) body.sha = expectedSha;

  const res = await fetch(
    `https://api.github.com/repos/${OWNER_REPO}/contents/ipo-data.json`,
    {
      method: "PUT",
      headers: githubHeaders(token),
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(8000)
    }
  );
  if (!res.ok) {
    let errText = "";
    try { errText = await res.text(); } catch (_) {}
    return { ok: false, status: res.status, reason: `github_write_http_${res.status}`, detail: errText.slice(0, 180) };
  }
  return { ok: true, status: res.status };
}

function getJsonBinKey(env) {
  return (env.JSONBIN_KEY || env.ADMIN_API_KEY || "").trim();
}

async function readJsonBinRecord(env) {
  const binKey = getJsonBinKey(env);
  if (!binKey) {
    return { ok: false, status: 0, reason: "jsonbin_key_not_configured" };
  }
  const binRes = await fetch(`https://api.jsonbin.io/v3/b/${JSONBIN_BIN_ID}/latest?t=${Date.now()}`, {
    headers: { "X-Master-Key": binKey },
    signal: AbortSignal.timeout(7000)
  });
  if (!binRes.ok) {
    return { ok: false, status: binRes.status, reason: `jsonbin_read_http_${binRes.status}` };
  }
  const binJson = await binRes.json();
  const envelope = binJson && binJson.record && typeof binJson.record === "object" ? binJson.record : {};
  const dbData = envelope.ipos || envelope;
  if (!dbData || typeof dbData !== "object") {
    return { ok: false, status: 502, reason: "invalid_jsonbin_record" };
  }
  return { ok: true, envelope, dbData };
}

async function writeJsonBinRecord(env, envelope, dbData) {
  const binKey = getJsonBinKey(env);
  const envelopeExtras = {};
  if (envelope && typeof envelope === "object" && envelope.ipos) {
    for (const [k, v] of Object.entries(envelope)) {
      if (k !== "ipos" && k !== "updatedAt") envelopeExtras[k] = v;
    }
  }
  const { payload: putPayload, compacted, tier } = fitJsonBinPayload(dbData, envelopeExtras, MAX_JSONBIN_BYTES);
  if (!binKey) {
    return { ok: false, status: 0, payload: putPayload, compacted, tier, detail: "jsonbin_key_not_configured" };
  }
  const putRes = await fetch(`https://api.jsonbin.io/v3/b/${JSONBIN_BIN_ID}`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      "X-Master-Key": binKey
    },
    body: JSON.stringify(putPayload),
    signal: AbortSignal.timeout(7000)
  });
  let errDetail = "";
  if (!putRes.ok) {
    try { errDetail = await putRes.text(); } catch (_) {}
  }
  return {
    ok: putRes.ok,
    status: putRes.status,
    payload: putPayload,
    compacted,
    tier,
    detail: errDetail.slice(0, 180)
  };
}

async function runSmartScheduledSync(env, { force = false, dryRun = false } = {}) {
  const clock = getIstClock();
  if (!force && !clock.isMarketHours) {
    return {
      ok: true,
      skipped: true,
      reason: "outside_market_hours",
      clock
    };
  }

  const readRes = await readJsonBinRecord(env);
  if (!readRes.ok) {
    return { ok: false, reason: readRes.reason, clock };
  }
  const { envelope, dbData } = readRes;

  const { liveSubIpos, needsFullSyncIpos } = selectActiveMarketIpos(dbData, clock.todayStr);
  if (liveSubIpos.length === 0 && needsFullSyncIpos.length === 0) {
    return {
      ok: true,
      skipped: true,
      reason: "no_active_ipos_today",
      clock
    };
  }

  // Cap per Worker run cleanly so subrequests remain well below platform limit
  const batch = liveSubIpos.slice(0, 10);
  const subResults = await Promise.all(
    batch.map(async ipo => {
      const res = await fetchLiveSubscriptionForWorker(ipo.chittorgarhKey);
      const changed = res.data ? mergeSubscriptionIntoIpo(ipo, res.data) : false;
      if (changed) ipo.lastUpdated = new Date().toISOString();
      return { id: ipo.id, name: ipo.name, fetched: Boolean(res.data), blocked: res.blocked, changed };
    })
  );

  const updatedIds = subResults.filter(r => r.changed).map(r => r.id);
  const blockedCount = subResults.filter(r => r.blocked).length;

  let jsonbinUpdated = false;
  if (updatedIds.length > 0 && !dryRun) {
    const writeRes = await writeJsonBinRecord(env, envelope, dbData);
    jsonbinUpdated = writeRes.ok;
  }

  let githubFallback = null;
  const token = (env.GITHUB_PAT || "").trim();
  if ((blockedCount > 0 || needsFullSyncIpos.length > 0) && token && !dryRun) {
    const cooldownMs = blockedCount > 0 ? 4 * 60 * 1000 : 14 * 60 * 1000;
    githubFallback = await dispatchFastGitHubIpoSyncIfIdle(token, cooldownMs);
  }

  return {
    ok: true,
    skipped: false,
    dryRun,
    clock,
    liveCheckedCount: batch.length,
    updatedCount: updatedIds.length,
    updatedIds,
    blockedCount,
    needsFullSyncIds: needsFullSyncIpos.map(x => x.id),
    jsonbinUpdated,
    githubFallback,
    results: subResults
  };
}

async function dispatchTelegramWorkflowIfPendingToday(token, workflowFile, {
  istTodayStr,
  windowStartMinutes,
  minRetryCooldownMs = 8 * 60 * 1000,
  inputs = { force_post: false }
} = {}) {
  if (!token || !workflowFile) return { dispatched: false, reason: "missing_config" };
  try {
    const runsRes = await fetch(
      `https://api.github.com/repos/${OWNER_REPO}/actions/workflows/${workflowFile}/runs?per_page=8`,
      { headers: githubHeaders(token), signal: AbortSignal.timeout(6000) }
    );
    if (runsRes.ok) {
      const runsJson = await runsRes.json();
      const runs = Array.isArray(runsJson.workflow_runs) ? runsJson.workflow_runs : [];
      const windowRuns = runs.filter(r => {
        if (!r || !r.created_at) return false;
        const c = getIstClock(new Date(r.created_at));
        return c.todayStr === istTodayStr && c.minutesOfDay >= (windowStartMinutes - 5);
      });
      if (windowRuns.some(r => r.status === "queued" || r.status === "in_progress" || r.conclusion === "success")) {
        return { dispatched: false, reason: "already_dispatched_or_succeeded" };
      }
      const latestWindowRun = windowRuns[0];
      if (latestWindowRun && latestWindowRun.created_at) {
        const ageMs = Date.now() - new Date(latestWindowRun.created_at).getTime();
        if (ageMs < minRetryCooldownMs) {
          return { dispatched: false, reason: "retry_cooldown" };
        }
      }
    }
    return await dispatchGithubWorkflow(token, workflowFile, inputs);
  } catch (err) {
    return { dispatched: false, reason: err.message || "dispatch_check_failed" };
  }
}

function hasLiveOrClosingIposToday(dbData, todayStr) {
  return Object.values(dbData || {}).some(ipo => {
    if (!ipo || ipo.isPublished === false || ipo.isAllotmentOut === true) return false;
    const open = (ipo.openDate || "").trim();
    const close = (ipo.closeDate || "").trim();
    const list = (ipo.listingDate || "").trim();
    if (list && todayStr >= list) return false;
    if (close && close === todayStr) return true;
    return Boolean(open && close && open <= todayStr && todayStr < close);
  });
}

function hasListingIposToday(dbData, todayStr) {
  return Object.values(dbData || {}).some(ipo => ipo && ipo.isPublished !== false && (ipo.listingDate || "").trim() === todayStr);
}

async function runScheduledTelegramDispatchers(env, clock = getIstClock(), preloadedDb = null) {
  const token = (env.GITHUB_PAT || "").trim();
  if (!token || !clock.isWeekday) return { skipped: true, reason: !clock.isWeekday ? "weekend" : "no_token" };

  const inListingWin = clock.minutesOfDay >= (9 * 60 + 45) && clock.minutesOfDay <= (10 * 60 + 45);
  const inSubWin = clock.minutesOfDay >= (17 * 60 + 30) && clock.minutesOfDay <= (18 * 60 + 45);
  const inFiiWin = clock.minutesOfDay >= (18 * 60 + 30) && clock.minutesOfDay <= (21 * 60);

  if (!inListingWin && !inSubWin && !inFiiWin) {
    return { skipped: true, reason: "outside_poster_windows" };
  }

  let dbData = preloadedDb;
  if ((inListingWin || inSubWin) && !dbData) {
    const readRes = await readJsonBinRecord(env);
    if (readRes.ok) dbData = readRes.dbData;
  }

  const out = {};
  if (inListingWin && (!dbData || hasListingIposToday(dbData, clock.todayStr))) {
    out.listing = await dispatchTelegramWorkflowIfPendingToday(token, LISTING_POSTER_WORKFLOW, {
      istTodayStr: clock.todayStr,
      windowStartMinutes: 9 * 60 + 45
    });
  }
  if (inSubWin && (!dbData || hasLiveOrClosingIposToday(dbData, clock.todayStr))) {
    out.subscription = await dispatchTelegramWorkflowIfPendingToday(token, SUB_POSTER_WORKFLOW, {
      istTodayStr: clock.todayStr,
      windowStartMinutes: 17 * 60 + 30
    });
  }
  if (inFiiWin) {
    out.fii = await dispatchTelegramWorkflowIfPendingToday(token, FII_POSTER_WORKFLOW, {
      istTodayStr: clock.todayStr,
      windowStartMinutes: 18 * 60 + 30,
      minRetryCooldownMs: 25 * 60 * 1000
    });
  }
  return out;
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const clock = getIstClock();
      let preloadedDb = null;
      try {
        const syncSummary = await runSmartScheduledSync(env);
        console.log("SmartCron:", JSON.stringify(syncSummary));
      } catch (err) {
        console.error("SmartCron Error:", err.message);
      }
      try {
        const tgSummary = await runScheduledTelegramDispatchers(env, clock, preloadedDb);
        console.log("TelegramCron:", JSON.stringify(tgSummary));
      } catch (err) {
        console.error("TelegramCron Error:", err.message);
      }
    })());
  },

  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";

    if (request.method === "OPTIONS") {
      if (origin && !isAllowedOrigin(origin)) {
        return new Response("Forbidden", { status: 403 });
      }
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const token = (env.GITHUB_PAT || "").trim();

    // 1. Health & configuration check (no secrets returned)
    if (request.method === "GET" && (path === "/health" || path === "/")) {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      return jsonResponse({
        ok: true,
        hasToken: Boolean(token),
        requiresPin: Boolean((env.ADMIN_KEY || "").trim()),
        adminAuth: true,
        adminUserStore: Boolean(env.USER_STORE),
        allotmentProxy: true,
        cloudProxy: true,
        hybridArchive: true,
        smartCron: true,
        smartSchedule: "Mon-Fri 09:30-17:30 IST (5m) + Exact Telegram Posters",
        subPosterAuto: true,
        newIpoPosterAuto: true,
        telegramAutoDispatch: true,
        userCloudStore: Boolean(env.USER_STORE),
        kfinAuto: true,
        purvaAuto: true,
        bigshareV2: true,
        maashitlaV2: true,
        abhipraAuto: true,
        accurateAuto: true,
        masAuto: true,
        repo: OWNER_REPO
      }, 200, origin);
    }

    // 1B. Private User Auth & Permanent Demat Cloud Store (Cloudflare Workers KV: env.USER_STORE)
    if (request.method === "GET" && path === "/user-store/health") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      return jsonResponse({
        ok: true,
        kvBound: Boolean(env.USER_STORE),
        hasAuthSecret: Boolean(getUserSessionSecret(env)),
        storage: "cloudflare-kv",
        maxAccountsPerUser: USER_DEMAT_MAX_ACCOUNTS
      }, 200, origin);
    }

    if (request.method === "POST" && path === "/user-auth/google") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);

      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const idToken = String(body.credential || "").trim();
      if (!idToken) return jsonResponse({ ok: false, error: "Missing Google credential token." }, 400, origin);

      try {
        const verifyRes = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`);
        if (!verifyRes.ok) {
          return jsonResponse({ ok: false, error: "Google token verification failed. Please sign in again." }, 401, origin);
        }
        const info = await verifyRes.json();
        const email = String(info.email || "").trim().toLowerCase();
        const verified = info.email_verified === true || info.email_verified === "true";
        if (!email || !verified || info.aud !== GOOGLE_CLIENT_ID) {
          return jsonResponse({ ok: false, error: "Unauthorized Google account or client ID mismatch." }, 401, origin);
        }

        const user = {
          id: String(info.sub || email),
          name: String(info.name || info.given_name || email.split("@")[0]).trim(),
          email,
          provider: "google",
          avatar: String(info.picture || "")
        };
        const sessionToken = await signUserSessionToken(env, user);
        return jsonResponse({ ok: true, user, sessionToken }, 200, origin);
      } catch (err) {
        return jsonResponse({ ok: false, error: "Google verification service error." }, 502, origin);
      }
    }

    if (request.method === "POST" && (path === "/user-auth/signup" || path === "/user-auth/login")) {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      if (!env.USER_STORE) {
        return jsonResponse({ ok: false, code: "kv_not_bound", error: "Cloud USER_STORE KV binding is not configured yet on liveipo-sync Worker." }, 503, origin);
      }

      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const email = String(body.email || "").trim().toLowerCase();
      const password = String(body.password || "");
      const fullName = String(body.name || "").trim().slice(0, 120);

      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return jsonResponse({ ok: false, error: "Please enter a valid Email ID." }, 400, origin);
      }
      if (password.length < 4) {
        return jsonResponse({ ok: false, error: "Password must be at least 4 characters." }, 400, origin);
      }

      const authKey = `auth:${email}`;
      const existing = await env.USER_STORE.get(authKey, "json");
      const isApple = /@(icloud|me|mac)\.com$|@privaterelay\.appleid\.com$/i.test(email);
      const provider = isApple ? "apple_email" : "email";

      if (path === "/user-auth/signup") {
        if (fullName.length < 2) {
          return jsonResponse({ ok: false, error: "Please enter your full name." }, 400, origin);
        }
        if (existing) {
          return jsonResponse({ ok: false, code: "already_exists", error: "This email is already registered. Please log in with your password." }, 409, origin);
        }
        const salt = generateHexSalt(16);
        const passHash = await hashUserPassword(password, salt);
        const profile = { name: fullName, email, provider, salt, passHash, createdAt: new Date().toISOString() };
        await env.USER_STORE.put(authKey, JSON.stringify(profile));
        const user = { id: "email_" + encodeURIComponent(email), name: fullName, email, provider };
        const sessionToken = await signUserSessionToken(env, user);
        return jsonResponse({ ok: true, user, sessionToken }, 200, origin);
      }

      // Login
      if (!existing) {
        return jsonResponse({ ok: false, code: "not_found", error: "No account found for this email. Switch to Create Account to register free." }, 404, origin);
      }
      const attemptHash = await hashUserPassword(password, existing.salt || "");
      if (!constantTimeEqual(attemptHash, existing.passHash || "")) {
        return jsonResponse({ ok: false, code: "wrong_password", error: "Incorrect password! Please try again." }, 401, origin);
      }
      const displayName = String(existing.name || email.split("@")[0]).trim();
      const user = { id: "email_" + encodeURIComponent(email), name: displayName, email, provider: existing.provider || provider };
      const sessionToken = await signUserSessionToken(env, user);
      return jsonResponse({ ok: true, user, sessionToken }, 200, origin);
    }

    if (request.method === "POST" && path === "/user-auth/delete") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      const sess = await verifyUserSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, code: "auth_expired", error: sess.error }, sess.status, origin);
      if (!env.USER_STORE) {
        return jsonResponse({ ok: false, code: "kv_not_bound", error: "Cloud USER_STORE KV binding is not configured yet." }, 503, origin);
      }
      await env.USER_STORE.delete(`demat:${sess.user.email}`);
      await env.USER_STORE.delete(`auth:${sess.user.email}`);
      await env.USER_STORE.delete(`legal_ack:${sess.user.email}`);
      return jsonResponse({ ok: true, deleted: true }, 200, origin);
    }

    // 1C. Editable Legal Pages (Terms & Conditions, Privacy Policy, Disclaimer) & User Consent Log
    if (request.method === "GET" && path === "/legal-pages") {
      try {
        const stored = env.USER_STORE ? await env.USER_STORE.get("site:legal", "json") : null;
        const headers = { "Cache-Control": "public, max-age=120" };
        if (stored && typeof stored === "object") {
          return new Response(JSON.stringify({ ok: true, exists: true, legal: stored }), {
            status: 200,
            headers: { "Content-Type": "application/json", ...corsHeaders(origin), ...headers }
          });
        }
        return new Response(JSON.stringify({ ok: true, exists: false, legal: null }), {
          status: 200,
          headers: { "Content-Type": "application/json", ...corsHeaders(origin), ...headers }
        });
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message || "Failed to load legal pages" }, 502, origin);
      }
    }

    if (request.method === "POST" && path === "/admin-legal/save") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      if (!env.USER_STORE) {
        return jsonResponse({ ok: false, error: "USER_STORE KV binding missing on liveipo-sync Worker." }, 503, origin);
      }
      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const prev = (await env.USER_STORE.get("site:legal", "json")) || {};
      const cleanEmail = String(body.officialEmail || prev.officialEmail || "support@liveipo.in").trim().slice(0, 120);
      const grievanceDays = Math.max(1, Math.min(365, parseInt(body.grievanceDays, 10) || 30));
      let version = String(body.version || prev.version || "1.0").trim().slice(0, 20);
      if (body.bumpVersion) {
        const parts = version.split(".").map(n => parseInt(n, 10));
        if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
          version = `${parts[0]}.${parts[1] + 1}`;
        } else {
          version = `${version}.1`;
        }
      }
      const legal = {
        version,
        effectiveDate: String(body.effectiveDate || prev.effectiveDate || new Date().toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })).trim().slice(0, 60),
        entityName: String(body.entityName || prev.entityName || "Live IPO (liveipo.in)").trim().slice(0, 120),
        officialEmail: cleanEmail,
        jurisdiction: String(body.jurisdiction || prev.jurisdiction || "Ahmedabad, Gujarat, India").trim().slice(0, 120),
        grievanceDays,
        termsHtml: String(body.termsHtml || prev.termsHtml || "").slice(0, 60000),
        privacyHtml: String(body.privacyHtml || prev.privacyHtml || "").slice(0, 60000),
        disclaimerHtml: String(body.disclaimerHtml || prev.disclaimerHtml || "").slice(0, 60000),
        updatedAt: new Date().toISOString(),
        updatedBy: (auth.user && auth.user.username) || "admin"
      };
      await env.USER_STORE.put("site:legal", JSON.stringify(legal));
      return jsonResponse({ ok: true, legal }, 200, origin);
    }

    if (request.method === "GET" && path === "/user-legal/status") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      const sess = await verifyUserSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, code: "auth_expired", error: sess.error }, sess.status, origin);
      if (!env.USER_STORE) {
        return jsonResponse({ ok: true, acceptedVersion: "", acceptedAt: null, currentVersion: "1.0" }, 200, origin);
      }
      const [ack, legal] = await Promise.all([
        env.USER_STORE.get(`legal_ack:${sess.user.email}`, "json"),
        env.USER_STORE.get("site:legal", "json")
      ]);
      return jsonResponse({
        ok: true,
        email: sess.user.email,
        acceptedVersion: (ack && ack.version) || "",
        acceptedAt: (ack && ack.acceptedAt) || null,
        currentVersion: (legal && legal.version) || "1.0"
      }, 200, origin);
    }

    if (request.method === "POST" && path === "/user-legal/accept") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      const sess = await verifyUserSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, code: "auth_expired", error: sess.error }, sess.status, origin);
      if (!env.USER_STORE) {
        return jsonResponse({ ok: false, code: "kv_not_bound", error: "Cloud USER_STORE KV binding is not configured yet." }, 503, origin);
      }
      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const legal = await env.USER_STORE.get("site:legal", "json");
      const version = String(body.version || (legal && legal.version) || "1.0").trim().slice(0, 20);
      const acceptedAt = new Date().toISOString();
      const record = {
        email: sess.user.email,
        name: sess.user.name || "",
        provider: sess.user.provider || "",
        version,
        acceptedAt
      };
      await env.USER_STORE.put(`legal_ack:${sess.user.email}`, JSON.stringify(record));
      return jsonResponse({ ok: true, acceptedVersion: version, acceptedAt }, 200, origin);
    }

    if (request.method === "GET" && path === "/user-demat") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      const sess = await verifyUserSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, code: "auth_expired", error: sess.error }, sess.status, origin);
      if (!env.USER_STORE) {
        return jsonResponse({ ok: false, code: "kv_not_bound", error: "Cloud USER_STORE KV binding is not configured yet on liveipo-sync Worker." }, 503, origin);
      }
      const stored = await env.USER_STORE.get(`demat:${sess.user.email}`, "json");
      const accounts = stored && Array.isArray(stored.accounts) ? stored.accounts : [];
      return jsonResponse({
        ok: true,
        email: sess.user.email,
        exists: Boolean(stored),
        accounts,
        updatedAt: (stored && stored.updatedAt) || null
      }, 200, origin);
    }

    if (request.method === "POST" && path === "/user-demat/save") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      const sess = await verifyUserSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, code: "auth_expired", error: sess.error }, sess.status, origin);
      if (!env.USER_STORE) {
        return jsonResponse({ ok: false, code: "kv_not_bound", error: "Cloud USER_STORE KV binding is not configured yet on liveipo-sync Worker." }, 503, origin);
      }

      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      if (!Array.isArray(body.accounts)) {
        return jsonResponse({ ok: false, error: "accounts must be an array." }, 400, origin);
      }
      if (body.accounts.length > USER_DEMAT_MAX_ACCOUNTS) {
        return jsonResponse({ ok: false, error: `Maximum ${USER_DEMAT_MAX_ACCOUNTS} Demat accounts allowed per user.` }, 400, origin);
      }

      const cleaned = [];
      for (let i = 0; i < body.accounts.length; i++) {
        const item = sanitizeDematAccountItem(body.accounts[i], i);
        if (item) cleaned.push(item);
      }

      const kvKey = `demat:${sess.user.email}`;
      if (cleaned.length === 0 && body.allowEmpty !== true) {
        const prev = await env.USER_STORE.get(kvKey, "json");
        if (prev && Array.isArray(prev.accounts) && prev.accounts.length > 0) {
          return jsonResponse({
            ok: false,
            code: "prevented_empty_wipe",
            error: "Refused empty overwrite of existing cloud Demat accounts."
          }, 409, origin);
        }
      }

      const updatedAt = new Date().toISOString();
      await env.USER_STORE.put(kvKey, JSON.stringify({
        email: sess.user.email,
        accounts: cleaned,
        updatedAt
      }));

      return jsonResponse({
        ok: true,
        email: sess.user.email,
        count: cleaned.length,
        updatedAt
      }, 200, origin);
    }

    // 1C. Server-Side Admin Authentication & Multi-User Management (PBKDF2 + HMAC + KV)
    if (request.method === "POST" && path === "/admin-auth/login") {
      if (origin && !isAdminOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Forbidden origin." }, 403, origin);
      }
      if (!env.USER_STORE) {
        return jsonResponse({ ok: false, error: "USER_STORE KV binding missing on liveipo-sync Worker." }, 503, origin);
      }
      const rl = await checkAdminRateLimit(env, request);
      if (rl.blocked) {
        const mins = Math.ceil((rl.retryAfterSec || 900) / 60);
        return jsonResponse({
          ok: false,
          code: "rate_limited",
          error: `ઘણા ખોટા પ્રયાસો! સુરક્ષા માટે ${mins} મિનિટ પછી ફરી પ્રયાસ કરો.`
        }, 429, origin);
      }

      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const username = normalizeAdminUsername(body.username);
      const password = String(body.password || "");
      if (!username || !password) {
        await recordAdminLoginFailure(env, request);
        return jsonResponse({ ok: false, error: "ખોટું યુઝરનેમ અથવા પાસવર્ડ!" }, 401, origin);
      }

      const usersMap = await getAdminUsersMap(env);
      const hasAnyAdmin = Object.keys(usersMap).length > 0;
      let userRec = null;

      if (!hasAnyAdmin) {
        // First-time bootstrap from encrypted Cloudflare Secrets (ADMIN_USER defaults to "admin", password = ADMIN_KEY)
        const bootUser = normalizeAdminUsername(env.ADMIN_USER || "admin") || "admin";
        const bootPass = (env.ADMIN_KEY || "").trim();
        if (!bootPass) {
          return jsonResponse({ ok: false, error: "Cloudflare Worker માં ADMIN_KEY Secret સેટ કરેલું નથી." }, 503, origin);
        }
        if (constantTimeEqual(username, bootUser) && constantTimeEqual(password, bootPass)) {
          const salt = generateHexSalt(16);
          const passHash = await hashAdminPassword(password, salt);
          const nowIso = new Date().toISOString();
          userRec = {
            username: bootUser,
            displayName: "Site Owner",
            role: "owner",
            salt,
            passHash,
            iterations: ADMIN_PBKDF2_ITERATIONS,
            tokenVersion: 1,
            bootstrapPassword: true,
            createdAt: nowIso,
            updatedAt: nowIso
          };
          usersMap[bootUser] = userRec;
          await saveAdminUsersMap(env, usersMap);
        }
      } else {
        const candidate = usersMap[username];
        if (candidate && candidate.salt && candidate.passHash) {
          const attemptHash = await hashAdminPassword(password, candidate.salt, Number(candidate.iterations || ADMIN_PBKDF2_ITERATIONS));
          if (constantTimeEqual(attemptHash, candidate.passHash)) {
            userRec = candidate;
          }
        }
      }

      if (!userRec) {
        await recordAdminLoginFailure(env, request);
        return jsonResponse({ ok: false, error: "ખોટું યુઝરનેમ અથવા પાસવર્ડ!" }, 401, origin);
      }

      await clearAdminLoginFailures(env, request);
      const { token: sessionToken, expiresAt } = await signAdminSessionToken(env, userRec);
      return jsonResponse({
        ok: true,
        token: sessionToken,
        expiresAt,
        user: sanitizeAdminUserPublic(userRec)
      }, 200, origin);
    }

    if (request.method === "GET" && path === "/admin-auth/verify") {
      if (origin && !isAdminOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Forbidden origin." }, 403, origin);
      }
      const sess = await verifyAdminSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, error: sess.error }, sess.status, origin);
      return jsonResponse({ ok: true, user: sess.user }, 200, origin);
    }

    if (request.method === "GET" && path === "/admin-users") {
      if (origin && !isAdminOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Forbidden origin." }, 403, origin);
      }
      const sess = await verifyAdminSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, error: sess.error }, sess.status, origin);
      const users = Object.values(sess.usersMap || {}).map(sanitizeAdminUserPublic);
      users.sort((a, b) => (a.role === b.role ? a.username.localeCompare(b.username) : (a.role === "owner" ? -1 : 1)));
      return jsonResponse({ ok: true, users, currentUser: sess.user }, 200, origin);
    }

    if (request.method === "POST" && path === "/admin-users/add") {
      if (origin && !isAdminOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Forbidden origin." }, 403, origin);
      }
      const sess = await verifyAdminSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, error: sess.error }, sess.status, origin);
      if (sess.user.role !== "owner") {
        return jsonResponse({ ok: false, error: "ફક્ત Owner જ નવો એડમિન યુઝર ઉમેરી શકે છે." }, 403, origin);
      }
      if (!env.USER_STORE) return jsonResponse({ ok: false, error: "USER_STORE KV binding missing." }, 503, origin);

      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const newUsername = normalizeAdminUsername(body.username);
      const displayName = String(body.displayName || "").trim().slice(0, 80) || newUsername;
      const role = body.role === "owner" ? "owner" : "admin";
      const password = String(body.password || "");

      if (!newUsername) {
        return jsonResponse({ ok: false, error: "Username ઓછામાં ઓછા 3 અક્ષરોનું હોવું જોઈએ (a-z, 0-9, . _ -)." }, 400, origin);
      }
      if (password.length < 8) {
        return jsonResponse({ ok: false, error: "Password ઓછામાં ઓછા 8 અક્ષરોનો હોવો જોઈએ." }, 400, origin);
      }
      const usersMap = await getAdminUsersMap(env);
      if (usersMap[newUsername]) {
        return jsonResponse({ ok: false, error: `Username "${newUsername}" પહેલેથી અસ્તિત્વમાં છે.` }, 409, origin);
      }
      const salt = generateHexSalt(16);
      const passHash = await hashAdminPassword(password, salt);
      const nowIso = new Date().toISOString();
      usersMap[newUsername] = {
        username: newUsername,
        displayName,
        role,
        salt,
        passHash,
        iterations: ADMIN_PBKDF2_ITERATIONS,
        tokenVersion: 1,
        bootstrapPassword: false,
        createdAt: nowIso,
        updatedAt: nowIso
      };
      await saveAdminUsersMap(env, usersMap);
      return jsonResponse({ ok: true, user: sanitizeAdminUserPublic(usersMap[newUsername]) }, 200, origin);
    }

    if (request.method === "POST" && path === "/admin-users/change-password") {
      if (origin && !isAdminOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Forbidden origin." }, 403, origin);
      }
      const sess = await verifyAdminSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, error: sess.error }, sess.status, origin);
      if (!env.USER_STORE) return jsonResponse({ ok: false, error: "USER_STORE KV binding missing." }, 503, origin);

      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const targetUsername = normalizeAdminUsername(body.targetUsername || sess.user.username);
      const isSelf = targetUsername === sess.user.username;
      const newPassword = String(body.newPassword || "");
      const currentPassword = String(body.currentPassword || "");

      if (!targetUsername) {
        return jsonResponse({ ok: false, error: "અમાન્ય Username." }, 400, origin);
      }
      if (!isSelf && sess.user.role !== "owner") {
        return jsonResponse({ ok: false, error: "બીજા યુઝરનો પાસવર્ડ ફક્ત Owner બદલી શકે છે." }, 403, origin);
      }
      if (newPassword.length < 8) {
        return jsonResponse({ ok: false, error: "નવો Password ઓછામાં ઓછા 8 અક્ષરોનો હોવો જોઈએ." }, 400, origin);
      }

      const usersMap = await getAdminUsersMap(env);
      const targetRec = usersMap[targetUsername];
      if (!targetRec) {
        return jsonResponse({ ok: false, error: "Admin user મળ્યો નથી." }, 404, origin);
      }

      if (isSelf) {
        if (!currentPassword) {
          return jsonResponse({ ok: false, error: "હાલનો Password દાખલ કરવો જરૂરી છે." }, 400, origin);
        }
        const checkHash = await hashAdminPassword(currentPassword, targetRec.salt, Number(targetRec.iterations || ADMIN_PBKDF2_ITERATIONS));
        if (!constantTimeEqual(checkHash, targetRec.passHash)) {
          return jsonResponse({ ok: false, error: "હાલનો Password ખોટો છે!" }, 401, origin);
        }
      }

      const newSalt = generateHexSalt(16);
      const newHash = await hashAdminPassword(newPassword, newSalt);
      targetRec.salt = newSalt;
      targetRec.passHash = newHash;
      targetRec.iterations = ADMIN_PBKDF2_ITERATIONS;
      targetRec.tokenVersion = Number(targetRec.tokenVersion || 1) + 1;
      targetRec.bootstrapPassword = false;
      targetRec.updatedAt = new Date().toISOString();
      usersMap[targetUsername] = targetRec;
      await saveAdminUsersMap(env, usersMap);

      let refreshed = null;
      if (isSelf) {
        refreshed = await signAdminSessionToken(env, targetRec);
      }
      return jsonResponse({
        ok: true,
        updatedUsername: targetUsername,
        ...(refreshed ? { token: refreshed.token, expiresAt: refreshed.expiresAt, user: sanitizeAdminUserPublic(targetRec) } : {})
      }, 200, origin);
    }

    if (request.method === "POST" && path === "/admin-users/delete") {
      if (origin && !isAdminOrigin(origin)) {
        return jsonResponse({ ok: false, error: "Forbidden origin." }, 403, origin);
      }
      const sess = await verifyAdminSessionToken(request, env);
      if (!sess.ok) return jsonResponse({ ok: false, error: sess.error }, sess.status, origin);
      if (sess.user.role !== "owner") {
        return jsonResponse({ ok: false, error: "ફક્ત Owner જ એડમિન યુઝર હટાવી શકે છે." }, 403, origin);
      }
      if (!env.USER_STORE) return jsonResponse({ ok: false, error: "USER_STORE KV binding missing." }, 503, origin);

      let body = {};
      try { body = await request.json(); } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }
      const targetUsername = normalizeAdminUsername(body.username);
      if (!targetUsername) return jsonResponse({ ok: false, error: "અમાન્ય Username." }, 400, origin);
      if (targetUsername === sess.user.username) {
        return jsonResponse({ ok: false, error: "તમે તમારું પોતાનું ચાલુ એકાઉન્ટ હટાવી શકતા નથી." }, 400, origin);
      }

      const usersMap = await getAdminUsersMap(env);
      const targetRec = usersMap[targetUsername];
      if (!targetRec) return jsonResponse({ ok: false, error: "Admin user મળ્યો નથી." }, 404, origin);

      const ownerCount = Object.values(usersMap).filter(u => u && u.role === "owner").length;
      if (targetRec.role === "owner" && ownerCount <= 1) {
        return jsonResponse({ ok: false, error: "છેલ્લું Owner એકાઉન્ટ હટાવી શકાતું નથી." }, 400, origin);
      }

      delete usersMap[targetUsername];
      await saveAdminUsersMap(env, usersMap);
      return jsonResponse({ ok: true, deletedUsername: targetUsername }, 200, origin);
    }

    // 1A. Reliable Hybrid Cloud Proxy (GitHub full archive + JSONBin compacted live store)
    if (request.method === "GET" && path === "/cloud-data") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      try {
        const [ghRes, jbRes] = await Promise.all([
          readGitHubIpoData(env),
          readJsonBinRecord(env)
        ]);
        if (!ghRes.ok && !jbRes.ok) {
          return jsonResponse({ ok: false, error: jbRes.reason || ghRes.reason }, 502, origin);
        }
        const merged = ghRes.ok
          ? mergeGitHubAndJsonBin(ghRes.ipos, jbRes.ok ? jbRes.dbData : null, { allowJsonBinOnlyKeys: !jbRes.ok ? false : true })
          : jbRes.dbData;
        return jsonResponse({
          ok: true,
          ipos: merged,
          source: ghRes.ok ? (jbRes.ok ? "hybrid" : "github") : "jsonbin",
          updatedAt: (jbRes.ok && jbRes.envelope.updatedAt) || new Date().toISOString()
        }, 200, origin);
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message || "Cloud read failed" }, 502, origin);
      }
    }

    if (request.method === "POST" && path === "/cloud-upsert") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }

      const action = String(body.action || "upsert").trim().toLowerCase();
      const cleanId = String(body.ipoId || "").trim().toUpperCase();
      const cleanOldId = String(body.oldIpoId || "").trim().toUpperCase();

      const applyMutation = (baseMap) => {
        let next = { ...(baseMap || {}) };
        if (action === "delete") {
          if (!cleanId) return { err: "Missing ipoId for delete" };
          delete next[cleanId];
        } else if (action === "replace") {
          if (!body.ipos || typeof body.ipos !== "object") {
            return { err: "Missing ipos object for replace" };
          }
          next = { ...body.ipos };
        } else {
          if (!cleanId || !body.ipoData || typeof body.ipoData !== "object") {
            return { err: "Missing ipoId or ipoData for upsert" };
          }
          if (cleanOldId && cleanOldId !== cleanId) {
            delete next[cleanOldId];
          }
          next[cleanId] = {
            ...body.ipoData,
            lastUpdated: new Date().toISOString()
          };
        }
        return { next };
      };

      try {
        const [ghRead, jbRead] = await Promise.all([
          readGitHubIpoData(env),
          readJsonBinRecord(env)
        ]);
        if (!ghRead.ok && !jbRead.ok) {
          return jsonResponse({ ok: false, error: jbRead.reason || ghRead.reason }, 502, origin);
        }

        const baseMerged = ghRead.ok
          ? mergeGitHubAndJsonBin(ghRead.ipos, jbRead.ok ? jbRead.dbData : null, { allowJsonBinOnlyKeys: action !== "delete" })
          : jbRead.dbData;

        const wasAllotmentOut = Boolean(action !== "delete" && action !== "replace" && cleanId && baseMerged?.[cleanId]?.isAllotmentOut);
        const isBrandNewIpo = Boolean(action === "upsert" && cleanId && !cleanOldId && !baseMerged?.[cleanId]);
        const wasAwaitingNewTg = Boolean(action !== "delete" && action !== "replace" && cleanId && baseMerged?.[cleanId]?.awaitingNewIpoTelegram);
        const stillAwaitingNewTg = Boolean(action !== "delete" && action !== "replace" && body.ipoData && body.ipoData.awaitingNewIpoTelegram);
        const alreadySentNewTg = Boolean(action !== "delete" && action !== "replace" && cleanId && baseMerged?.[cleanId]?.newIpoPosterSent);

        const mutated = applyMutation(baseMerged);
        if (mutated.err) {
          return jsonResponse({ ok: false, error: mutated.err }, 400, origin);
        }
        let nextData = mutated.next;

        // 1. Write full 100% uncompressed record to GitHub ipo-data.json (retry once on 409 SHA conflict)
        let ghWrite = { ok: false, reason: ghRead.reason || "skipped" };
        if (token) {
          const commitMsg = action === "delete"
            ? `Admin delete IPO ${cleanId}`
            : `Admin update ${cleanId || "IPO data"}`;
          ghWrite = await writeGitHubIpoData(env, nextData, commitMsg, ghRead.ok ? ghRead.sha : null);
          if (!ghWrite.ok && ghWrite.status === 409) {
            const freshGh = await readGitHubIpoData(env);
            if (freshGh.ok) {
              const reMutated = applyMutation(mergeGitHubAndJsonBin(freshGh.ipos, nextData, { allowJsonBinOnlyKeys: action !== "delete" }));
              if (!reMutated.err) {
                nextData = reMutated.next;
                ghWrite = await writeGitHubIpoData(env, nextData, commitMsg, freshGh.sha);
              }
            }
          }
        }

        // 2. Write auto-compacted <= 90KB mirror to JSONBin (preserves Android & Smart Cron compatibility)
        const jbWrite = await writeJsonBinRecord(env, jbRead.ok ? jbRead.envelope : {}, nextData);

        if (!ghWrite.ok && !jbWrite.ok) {
          return jsonResponse({
            ok: false,
            error: `Cloud save failed (JSONBin HTTP ${jbWrite.status}: ${jbWrite.detail || "error"}; GitHub: ${ghWrite.reason || "error"})`
          }, 502, origin);
        }

        // 3. Auto-trigger Telegram Allotment Out Poster ONLY when published & isAllotmentOut is true (newly flipped or newly published)
        const wasPublished = Boolean(baseMerged?.[cleanId] ? baseMerged[cleanId].isPublished !== false : false);
        const isNowPublished = Boolean(nextData?.[cleanId] && nextData[cleanId].isPublished !== false);
        const isNowAllotmentOut = Boolean(action !== "delete" && action !== "replace" && cleanId && nextData?.[cleanId]?.isAllotmentOut);
        let allotmentPosterDispatched = false;
        if (isNowPublished && isNowAllotmentOut && (!wasAllotmentOut || !wasPublished) && token) {
          const disp = await dispatchAllotmentPosterWorkflow(token, cleanId, false);
          allotmentPosterDispatched = Boolean(disp && disp.ok);
        }

        // 3B. Auto-trigger New IPO Important Dates & Details Poster strictly when published & finalized
        let newIpoPosterDispatched = false;
        const shouldDispatchNewIpo = Boolean(
          isNowPublished &&
          action === "upsert" &&
          !body.deferNewIpoPoster &&
          !stillAwaitingNewTg &&
          !alreadySentNewTg &&
          (isBrandNewIpo || wasAwaitingNewTg)
        );
        if (shouldDispatchNewIpo && token) {
          const dispNew = await dispatchGithubWorkflow(token, NEW_IPO_POSTER_WORKFLOW, {
            target_ipo_id: cleanId,
            force_post: false
          });
          newIpoPosterDispatched = Boolean(dispNew && dispNew.ok);
        }

        return jsonResponse({
          ok: true,
          ipos: nextData,
          githubSaved: ghWrite.ok,
          jsonbinSaved: jbWrite.ok,
          jsonbinCompacted: Boolean(jbWrite.compacted),
          jsonbinTier: jbWrite.tier || 0,
          allotmentPosterDispatched,
          newIpoPosterDispatched,
          updatedAt: jbWrite.payload.updatedAt
        }, 200, origin);
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message || "Cloud write failed" }, 502, origin);
      }
    }

    // 1B. Manual test/trigger endpoint for Smart Market-Aware Sync (PIN / origin protected)
    if ((request.method === "GET" || request.method === "POST") && path === "/cron-sync") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      const force = url.searchParams.get("force") === "1";
      const dryRun = url.searchParams.get("dryRun") === "1";
      try {
        const result = await runSmartScheduledSync(env, { force, dryRun });
        return jsonResponse(result, 200, origin);
      } catch (err) {
        return jsonResponse({ ok: false, error: err.message }, 500, origin);
      }
    }

    // 2. Get active company list from a specific registrar (public origin-locked)
    if (request.method === "GET" && path === "/allotment-companies") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);

      const regParam = url.searchParams.get("registrar") || "";
      const regUrlParam = url.searchParams.get("url") || "";
      const regId = normalizeRegistrarId(regParam, regUrlParam);

      if (CAPTCHA_GATED_REGISTRARS.has(regId) || regId === "UNKNOWN") {
        return jsonResponse({
          ok: true,
          registrarId: regId,
          autoSupported: false,
          captchaRequired: CAPTCHA_GATED_REGISTRARS.has(regId),
          companies: []
        }, 200, origin);
      }

      try {
        const companies = await fetchRegistrarCompanies(regId);
        return jsonResponse({
          ok: true,
          registrarId: regId,
          autoSupported: true,
          captchaRequired: false,
          companies
        }, 200, origin);
      } catch (err) {
        return jsonResponse({ ok: false, registrarId: regId, error: err.message }, 502, origin);
      }
    }

    // 3. Query Single PAN allotment status on registrar (public origin-locked)
    if (request.method === "POST" && path === "/allotment-check") {
      const auth = authorizeRequest(request, env, origin, { checkPin: false });
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);

      let body = {};
      try {
        body = await request.json();
      } catch (_) {
        return jsonResponse({ ok: false, error: "Invalid JSON payload." }, 400, origin);
      }

      const pan = String(body.pan || "").trim().toUpperCase();
      if (!/^[A-Z]{5}[0-9]{4}[A-Z]$/.test(pan)) {
        return jsonResponse({ ok: false, error: "Invalid PAN format." }, 400, origin);
      }

      const regId = normalizeRegistrarId(body.registrarId, body.registrarUrl);
      const portalUrl = getRegistrarPortalUrl(regId, body.registrarUrl);

      if (CAPTCHA_GATED_REGISTRARS.has(regId)) {
        return jsonResponse({
          ok: true,
          status: "CAPTCHA_REQUIRED",
          registrarId: regId,
          registrarUrl: portalUrl,
          sharesAllotted: 0,
          resultText: "Captcha required on official registrar portal"
        }, 200, origin);
      }

      if (regId === "UNKNOWN") {
        return jsonResponse({
          ok: true,
          status: "PORTAL_CHECK_REQUIRED",
          registrarId: regId,
          registrarUrl: portalUrl,
          sharesAllotted: 0,
          resultText: "Check directly on official registrar portal"
        }, 200, origin);
      }

      try {
        let resolvedCompany = null;
        if (body.resolvedCode) {
          resolvedCompany = { code: String(body.resolvedCode), name: body.companyName || "" };
        } else {
          const companies = await fetchRegistrarCompanies(regId);
          resolvedCompany = matchCompanyFromList(companies, body.companyName, body.companyCode);
          if (!resolvedCompany) {
            return jsonResponse({
              ok: true,
              status: "IPO_ARCHIVED",
              registrarId: regId,
              registrarUrl: portalUrl,
              sharesAllotted: 0,
              activeCompaniesCount: companies.length,
              resultText: "IPO not in registrar's live dropdown (archived or awaiting upload)"
            }, 200, origin);
          }
        }

        const answer = await queryRegistrarSinglePan(regId, resolvedCompany, pan);
        return jsonResponse({
          ok: true,
          registrarId: regId,
          registrarUrl: portalUrl,
          resolvedCode: resolvedCompany.code,
          resolvedName: resolvedCompany.name,
          ...answer
        }, 200, origin);
      } catch (err) {
        const httpStatus = err && err.rateLimited ? 429 : 502;
        return jsonResponse({
          ok: false,
          registrarId: regId,
          rateLimited: Boolean(err && err.rateLimited),
          retryAfter: (err && err.retryAfter) || 0,
          error: err.message || "Registrar lookup failed"
        }, httpStatus, origin);
      }
    }

    // 4A. Dispatch Allotment Out Telegram Poster workflow (manual/fallback)
    if (request.method === "POST" && path === "/dispatch-allotment-poster") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      if (!token) {
        return jsonResponse({ ok: false, error: "Cloudflare Worker માં GITHUB_PAT Secret સેટ કરેલું નથી." }, 500, origin);
      }
      let body = {};
      try { body = await request.json(); } catch (_) {}
      const cleanId = String(body.targetIpoId || "").trim().toUpperCase();
      if (!cleanId) return jsonResponse({ ok: false, error: "Missing targetIpoId" }, 400, origin);
      const disp = await dispatchAllotmentPosterWorkflow(token, cleanId, Boolean(body.forcePost));
      return jsonResponse({ ok: Boolean(disp && disp.ok), ...disp }, disp && disp.ok ? 200 : (disp.status || 502), origin);
    }

    // 4B. Dispatch Live & Closing Today Subscription Telegram Poster workflow (manual/immediate)
    if (request.method === "POST" && path === "/dispatch-sub-poster") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      if (!token) {
        return jsonResponse({ ok: false, error: "Cloudflare Worker માં GITHUB_PAT Secret સેટ કરેલું નથી." }, 500, origin);
      }
      let body = {};
      try { body = await request.json(); } catch (_) {}
      const cleanId = String(body.targetIpoId || "").trim().toUpperCase();
      const inputs = { force_post: Boolean(body.forcePost) };
      if (cleanId) inputs.target_ipo_id = cleanId;
      const disp = await dispatchGithubWorkflow(token, SUB_POSTER_WORKFLOW, inputs);
      return jsonResponse({ ok: Boolean(disp && disp.ok), ...disp }, disp && disp.ok ? 200 : (disp.status || 502), origin);
    }

    // 4C. Dispatch New IPO Important Dates & Details Telegram Poster workflow (fallback / manual)
    if (request.method === "POST" && path === "/dispatch-new-ipo-poster") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);
      if (!token) {
        return jsonResponse({ ok: false, error: "Cloudflare Worker માં GITHUB_PAT Secret સેટ કરેલું નથી." }, 500, origin);
      }
      let body = {};
      try { body = await request.json(); } catch (_) {}
      const cleanId = String(body.targetIpoId || "").trim().toUpperCase();
      if (!cleanId) return jsonResponse({ ok: false, error: "Missing targetIpoId" }, 400, origin);
      const disp = await dispatchGithubWorkflow(token, NEW_IPO_POSTER_WORKFLOW, {
        target_ipo_id: cleanId,
        force_post: Boolean(body.forcePost)
      });
      return jsonResponse({ ok: Boolean(disp && disp.ok), ...disp }, disp && disp.ok ? 200 : (disp.status || 502), origin);
    }

    // 4. Dispatch GitHub Actions sync workflow
    if (request.method === "POST" && path === "/dispatch") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);

      if (!token) {
        return jsonResponse({
          ok: false,
          status: 500,
          error: "Cloudflare Worker માં GITHUB_PAT Secret સેટ કરેલું નથી."
        }, 500, origin);
      }

      let body = {};
      try {
        body = await request.json();
      } catch (_) {}

      const cleanId = String(body.targetIpoId || "").trim().toUpperCase();
      const cleanUrl = String(body.targetChittorgarhUrl || "").trim();
      const inputs = {
        sync_mode: (cleanId || cleanUrl) ? "single" : String(body.syncMode || "all")
      };
      if (cleanId) {
        inputs.target_ipo_id = cleanId;
      }
      if (cleanUrl) {
        inputs.target_chittorgarh_url = cleanUrl;
      }

      const dispatchStartedAt = Date.now() - 8000;
      const ghRes = await fetch(
        `https://api.github.com/repos/${OWNER_REPO}/actions/workflows/${WORKFLOW_FILE}/dispatches`,
        {
          method: "POST",
          headers: githubHeaders(token),
          body: JSON.stringify({ ref: "main", inputs })
        }
      );

      if (ghRes.status === 204 || ghRes.ok) {
        return jsonResponse({ ok: true, status: ghRes.status, dispatchStartedAt }, 200, origin);
      }

      let errMsg = `GitHub HTTP ${ghRes.status}`;
      try {
        const errJson = await ghRes.json();
        if (errJson && errJson.message) errMsg = `${errJson.message} (HTTP ${ghRes.status})`;
      } catch (_) {}

      if (ghRes.status === 401 || ghRes.status === 403) {
        errMsg = `Cloudflare માં સેવ કરેલ GITHUB_PAT અમાન્ય છે અથવા 'workflow' પરમિશન ખૂટે છે (${errMsg}).`;
      }

      return jsonResponse({ ok: false, status: ghRes.status, error: errMsg }, ghRes.status, origin);
    }

    // 5. Poll latest workflow run status
    if (request.method === "GET" && path === "/status") {
      const auth = await authorizeAdminRequest(request, env, origin);
      if (!auth.ok) return jsonResponse({ ok: false, error: auth.error }, auth.status, origin);

      if (!token) {
        return jsonResponse({ ok: false, status: 500, run: null, error: "Missing GITHUB_PAT secret" }, 500, origin);
      }

      const sinceMs = Number(url.searchParams.get("since") || 0);
      const runIdParam = Number(url.searchParams.get("runId") || 0);

      const ghRes = await fetch(
        `https://api.github.com/repos/${OWNER_REPO}/actions/workflows/${WORKFLOW_FILE}/runs?event=workflow_dispatch&per_page=6`,
        { headers: githubHeaders(token) }
      );

      if (!ghRes.ok) {
        return jsonResponse({ ok: false, status: ghRes.status, run: null }, ghRes.status, origin);
      }

      const data = await ghRes.json();
      const runs = Array.isArray(data.workflow_runs) ? data.workflow_runs : [];
      let matched = null;
      if (runIdParam) {
        matched = runs.find(r => r.id === runIdParam) || null;
      }
      if (!matched && sinceMs) {
        matched = runs.find(r => new Date(r.created_at).getTime() >= sinceMs) || null;
      }

      return jsonResponse({
        ok: true,
        run: matched ? {
          id: matched.id,
          status: matched.status,
          conclusion: matched.conclusion,
          html_url: matched.html_url,
          created_at: matched.created_at,
          updated_at: matched.updated_at
        } : null
      }, 200, origin);
    }

    return jsonResponse({ ok: false, error: "Not found" }, 404, origin);
  }
};
