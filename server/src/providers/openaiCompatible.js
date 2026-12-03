import { fetchJson } from "./http.js";

// Factory for OpenAI-compatible chat APIs (OpenAI, DeepSeek, and any
// custom provider that speaks the same dialect).
export function createOpenAiCompatible(defaultBase) {
  const base = (conn) => (conn.baseUrl || defaultBase || "").replace(/\/+$/, "");
  const auth = (conn) => ({ Authorization: `Bearer ${conn.apiKey}` });

  return {
    async listModels(conn) {
      const { json } = await fetchJson(`${base(conn)}/models`, { headers: auth(conn) });
      const list = (json && json.data) || [];
      return list.map((m) => ({ id: m.id })).filter((m) => m.id);
    },

    async chat(conn, { model, system, messages, maxTokens }) {
      const msgs = [];
      if (system) msgs.push({ role: "system", content: system });
      for (const m of messages || []) msgs.push({ role: m.role, content: m.content });
      const { json } = await fetchJson(`${base(conn)}/chat/completions`, {
        method: "POST",
        headers: auth(conn),
        body: { model, messages: msgs, ...(maxTokens ? { max_tokens: maxTokens } : {}) },
      });
      const choice = json && json.choices && json.choices[0];
      const text = choice && choice.message ? choice.message.content || "" : "";
      const u = (json && json.usage) || {};
      return {
        text,
        usage: {
          promptTokens: u.prompt_tokens || 0,
          completionTokens: u.completion_tokens || 0,
          totalTokens: u.total_tokens || (u.prompt_tokens || 0) + (u.completion_tokens || 0),
        },
      };
    },
  };
}
