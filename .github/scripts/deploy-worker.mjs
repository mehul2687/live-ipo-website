import fs from "node:fs";
import assert from "node:assert/strict";

const TARGET_WORKER = "liveipo-sync";
const ENTRY_FILE = "cloudflare-worker.js";
const DEFAULT_COMPAT_DATE = "2024-11-01";
const WORKER_HEALTH_URL = "https://liveipo-sync.mehul2687.workers.dev/health";

function parseWranglerConfig(tomlText) {
  const nameMatch = tomlText.match(/^\s*name\s*=\s*"([^"]+)"/m);
  const mainMatch = tomlText.match(/^\s*main\s*=\s*"([^"]+)"/m);
  const compatMatch = tomlText.match(/^\s*compatibility_date\s*=\s*"([^"]+)"/m);
  const cronsMatch = tomlText.match(/^\s*crons\s*=\s*\[([^\]]*)\]/m);

  const crons = [];
  if (cronsMatch && cronsMatch[1]) {
    for (const m of cronsMatch[1].matchAll(/"([^"]+)"/g)) {
      crons.push(m[1]);
    }
  }

  return {
    name: nameMatch ? nameMatch[1].trim() : "",
    main: mainMatch ? mainMatch[1].trim() : "",
    compatibilityDate: compatMatch ? compatMatch[1].trim() : DEFAULT_COMPAT_DATE,
    crons
  };
}

export async function deployLiveIpoWorker({
  apiToken = process.env.CLOUDFLARE_API_TOKEN || "",
  accountId = process.env.CLOUDFLARE_ACCOUNT_ID || "",
  fetchImpl = globalThis.fetch,
  verifyDelayMs = 2500
} = {}) {
  const token = String(apiToken).trim();
  const account = String(accountId).trim();
  if (!token || !account) {
    throw new Error("Missing CLOUDFLARE_API_TOKEN or CLOUDFLARE_ACCOUNT_ID");
  }

  const tomlText = fs.readFileSync("wrangler.toml", "utf8");
  const cfg = parseWranglerConfig(tomlText);
  assert.equal(cfg.name, TARGET_WORKER, `Security lock: wrangler.toml name must be "${TARGET_WORKER}", got "${cfg.name}"`);
  assert.equal(cfg.main, ENTRY_FILE, `Security lock: wrangler.toml main must be "${ENTRY_FILE}", got "${cfg.main}"`);

  const workerCode = fs.readFileSync(ENTRY_FILE, "utf8");
  const apiBase = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/workers/scripts/${TARGET_WORKER}`;
  const authHeaders = { Authorization: `Bearer ${token}` };

  // 1. Read existing Worker settings to preserve all secret/binding types safely
  const keepBindingTypes = new Set([
    "secret_text",
    "plain_text",
    "kv_namespace",
    "r2_bucket",
    "d1",
    "durable_object_namespace",
    "queue",
    "service",
    "analytics_engine"
  ]);
  let compatDate = cfg.compatibilityDate || DEFAULT_COMPAT_DATE;
  let compatFlags = [];
  let hasUserStoreBinding = false;

  try {
    const settingsRes = await fetchImpl(`${apiBase}/settings`, { headers: authHeaders });
    if (settingsRes.ok) {
      const settingsJson = await settingsRes.json();
      const s = (settingsJson && settingsJson.result) || {};
      if (s.compatibility_date) compatDate = s.compatibility_date;
      if (Array.isArray(s.compatibility_flags)) compatFlags = s.compatibility_flags;
      for (const b of (s.bindings || [])) {
        if (b && b.type) keepBindingTypes.add(b.type);
        if (b && b.name === "USER_STORE" && b.type === "kv_namespace") {
          hasUserStoreBinding = true;
        }
      }
      console.log(`ℹ️ Loaded existing settings for ${TARGET_WORKER} (bindings preserved: ${Array.from(keepBindingTypes).join(", ")}; USER_STORE=${hasUserStoreBinding})`);
    } else {
      console.log(`ℹ️ Existing /settings returned HTTP ${settingsRes.status}; using safe default keep_bindings.`);
    }
  } catch (err) {
    console.log(`ℹ️ Skipping optional /settings read (${err.message}); using safe default keep_bindings.`);
  }

  // 1b. Auto-discover or create private KV namespace 'liveipo-user-store' for USER_STORE if not yet bound
  const extraBindings = [];
  if (!hasUserStoreBinding) {
    try {
      const kvBase = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/storage/kv/namespaces`;
      const listRes = await fetchImpl(`${kvBase}?per_page=100`, { headers: authHeaders });
      if (listRes.ok) {
        const listJson = await listRes.json();
        const found = (listJson && Array.isArray(listJson.result))
          ? listJson.result.find(ns => ns && ns.title === "liveipo-user-store")
          : null;
        let nsId = found ? found.id : "";
        if (!nsId) {
          const createRes = await fetchImpl(kvBase, {
            method: "POST",
            headers: { ...authHeaders, "Content-Type": "application/json" },
            body: JSON.stringify({ title: "liveipo-user-store" })
          });
          if (createRes.ok) {
            const createJson = await createRes.json();
            nsId = createJson?.result?.id || "";
            if (nsId) console.log(`✅ Created private KV namespace 'liveipo-user-store' (id: ${nsId})`);
          } else {
            console.log(`ℹ️ KV namespace create skipped (HTTP ${createRes.status}); token may not have KV Edit scope.`);
          }
        } else {
          console.log(`ℹ️ Found existing KV namespace 'liveipo-user-store' (id: ${nsId})`);
        }
        if (nsId) {
          extraBindings.push({ type: "kv_namespace", name: "USER_STORE", namespace_id: nsId });
        }
      } else {
        console.log(`ℹ️ KV namespace lookup skipped (HTTP ${listRes.status}); token may not have Workers KV scope.`);
      }
    } catch (kvErr) {
      console.log(`ℹ️ Optional KV auto-setup skipped (${kvErr.message}).`);
    }
  }

  // 2. Upload ES module strictly to liveipo-sync (never calls account-wide /workers/subdomain)
  const metadata = {
    main_module: ENTRY_FILE,
    compatibility_date: compatDate,
    ...(compatFlags.length > 0 ? { compatibility_flags: compatFlags } : {}),
    keep_bindings: Array.from(keepBindingTypes),
    ...(extraBindings.length > 0 ? { bindings: extraBindings } : {})
  };

  const form = new FormData();
  form.append("metadata", new Blob([JSON.stringify(metadata)], { type: "application/json" }));
  form.append(ENTRY_FILE, new Blob([workerCode], { type: "application/javascript+module" }), ENTRY_FILE);

  const putRes = await fetchImpl(apiBase, {
    method: "PUT",
    headers: authHeaders,
    body: form
  });
  const putText = await putRes.text();
  let putJson = null;
  try { putJson = JSON.parse(putText); } catch (_) {}

  if (!putRes.ok || !putJson || !putJson.success) {
    const errDetail = (putJson && Array.isArray(putJson.errors) && putJson.errors.length > 0)
      ? JSON.stringify(putJson.errors)
      : putText.slice(0, 300);
    throw new Error(`Cloudflare script upload failed (HTTP ${putRes.status}): ${errDetail}`);
  }
  console.log(`✅ Uploaded ${ENTRY_FILE} to ${TARGET_WORKER} (id: ${putJson.result?.id || TARGET_WORKER})`);

  // 3. Ensure Cron triggers remain synced when defined in wrangler.toml
  if (cfg.crons.length > 0) {
    const schedRes = await fetchImpl(`${apiBase}/schedules`, {
      method: "PUT",
      headers: {
        ...authHeaders,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(cfg.crons.map(cron => ({ cron })))
    });
    if (!schedRes.ok) {
      const st = await schedRes.text();
      console.warn(`⚠️ Cron schedule sync warning (HTTP ${schedRes.status}): ${st.slice(0, 200)}`);
    } else {
      console.log(`✅ Verified Cron schedules on ${TARGET_WORKER}: ${cfg.crons.join(", ")}`);
    }
  }

  // 4. Verify live Worker health + secrets intact
  if (verifyDelayMs > 0) {
    await new Promise(r => setTimeout(r, verifyDelayMs));
  }
  const healthRes = await fetchImpl(`${WORKER_HEALTH_URL}?_t=${Date.now()}`);
  if (!healthRes.ok) {
    throw new Error(`Post-deploy health check HTTP ${healthRes.status}`);
  }
  const healthJson = await healthRes.json();
  assert.equal(Boolean(healthJson && healthJson.ok), true, "Worker /health ok must be true");
  assert.equal(Boolean(healthJson && healthJson.hasToken), true, "Worker GITHUB_PAT secret must remain intact");
  console.log(`🎉 Post-deploy live check PASSED:`, JSON.stringify(healthJson));
  return healthJson;
}

if (process.argv[1] && process.argv[1].endsWith("deploy-worker.mjs")) {
  deployLiveIpoWorker().catch(err => {
    console.error("❌ Deploy failed:", err.message);
    process.exit(1);
  });
}
