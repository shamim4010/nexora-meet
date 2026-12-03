import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

// AES-256-GCM authenticated encryption for provider API secrets.
// The key comes from the CREDENTIALS_KEY environment variable (64 hex chars
// = 32 bytes) and is managed OUTSIDE the database, per the security spec.
// Ciphertext format: v1.<iv base64>.<authTag base64>.<ciphertext base64>

function loadKey() {
  const hex = (process.env.CREDENTIALS_KEY || "").trim();
  if (!/^[0-9a-fA-F]{64}$/.test(hex)) {
    throw new Error("CREDENTIALS_KEY is not configured (expected 64 hex characters).");
  }
  return Buffer.from(hex, "hex");
}

export function encryptSecret(plain) {
  const key = loadKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const ct = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64"), tag.toString("base64"), ct.toString("base64")].join(".");
}

export function decryptSecret(enc) {
  if (!enc) return null;
  const parts = String(enc).split(".");
  if (parts.length !== 4 || parts[0] !== "v1") throw new Error("Stored secret has an unknown format.");
  const key = loadKey();
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(parts[1], "base64"));
  decipher.setAuthTag(Buffer.from(parts[2], "base64"));
  const pt = Buffer.concat([decipher.update(Buffer.from(parts[3], "base64")), decipher.final()]);
  return pt.toString("utf8");
}

export function last4(secret) {
  const s = String(secret || "");
  return s.length >= 4 ? s.slice(-4) : s;
}
