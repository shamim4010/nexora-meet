// Minimal JSON HTTP helper for provider adapters: timeout + one retry on
// network failure, normalized errors. Provider failures must never crash
// the app, so callers always receive either parsed data or a thrown Error
// with a readable message (never containing the API key).

export async function fetchJson(url, { method = "GET", headers = {}, body, timeoutMs = 20000 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json", ...headers },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: ctrl.signal,
      });
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
      if (!res.ok) {
        const msg =
          (json && json.error && (json.error.message || json.error.status)) ||
          (json && json.message) ||
          text.slice(0, 200) ||
          res.statusText;
        const err = new Error(`Provider returned ${res.status}: ${String(msg).slice(0, 300)}`);
        err.status = res.status;
        throw err;
      }
      return { status: res.status, json, text };
    } catch (e) {
      if (e && e.status) throw e; // HTTP error: do not retry
      lastErr = e && e.name === "AbortError" ? new Error("Provider request timed out.") : e;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 600));
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error("Provider request failed.");
}
