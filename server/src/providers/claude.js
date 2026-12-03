import { fetchJson } from "./http.js";

// Anthropic Claude: x-api-key auth, /messages API with a separate system
// field and a required max_tokens.
const DEFAULT_BASE = "https://api.anthropic.com/v1";
const VERSION = "2023-06-01";

const base = (conn) => (conn.baseUrl || DEFAULT_BASE).replace(/\/+$/, "");
const headers = (conn) => ({ "x-api-key": conn.apiKey, "anthropic-version": VERSION });

export const claudeAdapter = {
  async listModels(conn) {
    const { json } = await fetchJson(`${base(conn)}/models`, { headers: headers(conn) });
    const list = (json && json.data) || [];
    return list.map((m) => ({ id: m.id, name: m.display_name || m.id })).filter((m) => m.id);
  },

  async chat(conn, { model, system, messages, maxTokens }) {
    const { json } = await fetchJson(`${base(conn)}/messages`, {
      method: "POST",
      headers: headers(conn),
      body: {
        model,
        max_tokens: maxTokens || 1024,
        ...(system ? { system } : {}),
        messages: (messages || []).map((m) => ({ role: m.role, content: m.content })),
      },
    });
    const blocks = (json && json.content) || [];
    const text = blocks.filter((b) => b.type === "text").map((b) => b.text).join("");
    const u = (json && json.usage) || {};
    return {
      text,
      usage: {
        promptTokens: u.input_tokens || 0,
        completionTokens: u.output_tokens || 0,
        totalTokens: (u.input_tokens || 0) + (u.output_tokens || 0),
      },
    };
  },
};
