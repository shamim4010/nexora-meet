import { fetchJson } from "./http.js";

// Custom Agent Webhook: the connection's baseUrl IS the webhook endpoint.
// Test = a signed-shape ping event; chat = an event the endpoint answers
// with JSON { text } or a plain-text body. There is no model list.
export const webhookAdapter = {
  async listModels() {
    return [];
  },

  async ping(conn) {
    const { status } = await fetchJson(conn.baseUrl, {
      method: "POST",
      body: { event: "nexora.ping", at: new Date().toISOString() },
    });
    return { status };
  },

  async chat(conn, { model, system, messages }) {
    const { json, text } = await fetchJson(conn.baseUrl, {
      method: "POST",
      body: { event: "nexora.chat", model: model || null, system: system || null, messages: messages || [] },
    });
    const out = json && typeof json.text === "string" ? json.text : text || "";
    return { text: out, usage: { promptTokens: 0, completionTokens: 0, totalTokens: 0 } };
  },
};
