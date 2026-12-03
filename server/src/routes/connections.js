import { Router } from "express";
import { all, get, run, audit, uid, now } from "../db/index.js";
import { requireAuth } from "../auth.js";
import { encryptSecret, decryptSecret, last4 } from "../crypto.js";
import { testConnection } from "../providers/index.js";

// Provider connections (Phase 2). API secrets are stored ONLY as
// AES-256-GCM ciphertext (see ../crypto.js) and are never returned by any
// endpoint — the API exposes a masked hint (last 4) at most.
const router = Router();
router.use(requireAuth);

function serialize(row) {
  let models = [];
  try { models = row.models_json ? JSON.parse(row.models_json) : []; } catch { models = []; }
  return {
    id: row.id,
    providerId: row.provider_id,
    providerSlug: row.provider_slug,
    providerName: row.provider_name,
    providerKind: row.provider_kind,
    label: row.label,
    baseUrl: row.base_url || row.provider_base_url || null,
    hasSecret: !!row.secret_enc,
    secretMasked: row.secret_enc ? `••••••••${row.secret_last4 || ""}` : null,
    status: row.status,
    lastCheckedAt: row.last_checked_at,
    lastError: row.last_error,
    models,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const JOIN =
  "SELECT c.*, p.slug AS provider_slug, p.name AS provider_name, p.kind AS provider_kind, p.base_url AS provider_base_url " +
  "FROM ai_connections c JOIN ai_providers p ON p.id = c.provider_id";

router.get("/", async (req, res) => {
  res.json({ connections: (await all(`${JOIN} ORDER BY c.created_at ASC`)).map(serialize) });
});

router.post("/", async (req, res) => {
  const { providerId, label, apiKey, baseUrl } = req.body || {};
  const provider = await get("SELECT * FROM ai_providers WHERE id = ?", providerId);
  if (!provider) return res.status(400).json({ error: "Unknown provider." });

  const isWebhook = provider.slug === "webhook";
  const cleanLabel = typeof label === "string" && label.trim() ? label.trim().slice(0, 80) : provider.name;
  const cleanBase = typeof baseUrl === "string" && baseUrl.trim() ? baseUrl.trim().slice(0, 300) : null;
  const cleanKey = typeof apiKey === "string" ? apiKey.trim() : "";

  if (isWebhook && !cleanBase) return res.status(400).json({ error: "A webhook URL is required." });
  if (provider.slug === "custom" && !cleanBase) return res.status(400).json({ error: "A base URL is required for a custom provider." });
  if (!isWebhook && !cleanKey) return res.status(400).json({ error: "An API key is required." });
  if (cleanBase && !/^https?:\/\//i.test(cleanBase)) return res.status(400).json({ error: "Base URL must start with http:// or https://" });

  let secretEnc = null;
  try {
    if (cleanKey) secretEnc = encryptSecret(cleanKey);
  } catch (e) {
    return res.status(500).json({ error: e.message });
  }

  const id = uid();
  const ts = now();
  await run(
    "INSERT INTO ai_connections (id, provider_id, label, secret_enc, secret_last4, base_url, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'untested', ?, ?)",
    id, provider.id, cleanLabel, secretEnc, cleanKey ? last4(cleanKey) : null, cleanBase, ts, ts
  );
  await audit("owner", req.user.sub, "connection.create", `${provider.name} / ${cleanLabel}`);
  res.status(201).json({ connection: serialize(await get(`${JOIN} WHERE c.id = ?`, id)) });
});

router.patch("/:id", async (req, res) => {
  const row = await get("SELECT * FROM ai_connections WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Connection not found" });
  const { label, apiKey, baseUrl } = req.body || {};

  const nextLabel = typeof label === "string" && label.trim() ? label.trim().slice(0, 80) : row.label;
  let nextBase = row.base_url;
  if (typeof baseUrl === "string") {
    nextBase = baseUrl.trim() ? baseUrl.trim().slice(0, 300) : null;
    if (nextBase && !/^https?:\/\//i.test(nextBase)) return res.status(400).json({ error: "Base URL must start with http:// or https://" });
  }

  let secretEnc = row.secret_enc;
  let secretLast4 = row.secret_last4;
  let resetTest = false;
  if (typeof apiKey === "string" && apiKey.trim()) {
    try {
      secretEnc = encryptSecret(apiKey.trim());
    } catch (e) {
      return res.status(500).json({ error: e.message });
    }
    secretLast4 = last4(apiKey.trim());
    resetTest = true;
  }
  if (nextBase !== row.base_url) resetTest = true;

  await run(
    "UPDATE ai_connections SET label = ?, base_url = ?, secret_enc = ?, secret_last4 = ?, status = ?, models_json = ?, last_error = NULL, updated_at = ? WHERE id = ?",
    nextLabel, nextBase, secretEnc, secretLast4,
    resetTest ? "untested" : row.status,
    resetTest ? null : row.models_json,
    now(), row.id
  );
  await audit("owner", req.user.sub, "connection.update", row.label);
  res.json({ connection: serialize(await get(`${JOIN} WHERE c.id = ?`, row.id)) });
});

router.delete("/:id", async (req, res) => {
  const row = await get("SELECT * FROM ai_connections WHERE id = ?", req.params.id);
  if (!row) return res.status(404).json({ error: "Connection not found" });
  await run("DELETE FROM ai_connections WHERE id = ?", row.id);
  await audit("owner", req.user.sub, "connection.delete", row.label);
  res.json({ ok: true });
});

router.post("/:id/test", async (req, res) => {
  const row = await get(`${JOIN} WHERE c.id = ?`, req.params.id);
  if (!row) return res.status(404).json({ error: "Connection not found" });

  let apiKey = null;
  try {
    apiKey = row.secret_enc ? decryptSecret(row.secret_enc) : null;
  } catch (e) {
    await run("UPDATE ai_connections SET status = 'error', last_error = ?, last_checked_at = ?, updated_at = ? WHERE id = ?",
      "Stored secret could not be decrypted. Re-enter the API key.", now(), now(), row.id);
    return res.status(500).json({ error: "Stored secret could not be decrypted. Re-enter the API key." });
  }

  const conn = { apiKey, baseUrl: row.base_url || row.provider_base_url || null };
  try {
    const { models } = await testConnection(row.provider_slug, conn);
    await run(
      "UPDATE ai_connections SET status = 'ok', last_error = NULL, models_json = ?, last_checked_at = ?, updated_at = ? WHERE id = ?",
      JSON.stringify(models), now(), now(), row.id
    );
    await audit("owner", req.user.sub, "connection.test_ok", `${row.provider_name} / ${row.label}: ${models.length} models`);
    res.json({ ok: true, connection: serialize(await get(`${JOIN} WHERE c.id = ?`, row.id)) });
  } catch (e) {
    const message = String(e.message || "Connection test failed.").slice(0, 300);
    await run("UPDATE ai_connections SET status = 'error', last_error = ?, last_checked_at = ?, updated_at = ? WHERE id = ?",
      message, now(), now(), row.id);
    await audit("owner", req.user.sub, "connection.test_error", `${row.provider_name} / ${row.label}: ${message}`);
    res.json({ ok: false, error: message, connection: serialize(await get(`${JOIN} WHERE c.id = ?`, row.id)) });
  }
});

export default router;
