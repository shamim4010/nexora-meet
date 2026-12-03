import * as SecureStore from "expo-secure-store";

// Production API. To point the app at a local dev server, change this one
// constant (e.g. "http://192.168.1.10:4000" — your computer's LAN address,
// since "localhost" inside the phone means the phone itself).
export const API_URL = "https://nexora-server-z4ka.onrender.com";

const TOKEN_KEY = "nexora_token";

// SecureStore is async; keep an in-memory copy so api() can read the token
// synchronously, exactly like the web client reads localStorage.
let cachedToken = null;

export async function loadToken() {
  try {
    cachedToken = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    cachedToken = null;
  }
  return cachedToken;
}

export function getToken() {
  return cachedToken;
}

export async function setToken(t) {
  cachedToken = t || null;
  try {
    if (t) await SecureStore.setItemAsync(TOKEN_KEY, t);
    else await SecureStore.deleteItemAsync(TOKEN_KEY);
  } catch {
    // Storage failure must not crash the session; the in-memory copy works.
  }
}

// Mirrors src/lib/api.js on the web: JSON in/out, Bearer token, throws an
// Error carrying the server's `error` message on non-2xx responses.
export async function api(path, options = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(API_URL + path, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: "Bearer " + token } : {}),
        ...(options.headers || {}),
      },
    });
  } catch (e) {
    throw new Error("Could not reach the server. The free server may be waking up — wait a few seconds and retry.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Request failed (" + res.status + ")");
  return data;
}
