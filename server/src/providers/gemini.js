import { fetchJson } from "./http.js";

// Google Gemini: API key passed as ?key=, models under /models, chat via
// :generateContent with contents[] and an optional systemInstruction.
const DEFAULT_BASE = "https://generativelanguage.googleapis.com/v1beta";

const base = (conn) => (conn.baseUrl || DEFAULT_BASE).replace(/\/+$/, "");
const keyQ = (conn) => `key=${encodeURIComponent(conn.apiKey)}`;

export const geminiAdapter = {
  async listModels(conn) {
    const { json } = await fetchJson(`${base(conn)}/models?${keyQ(conn)}`);
    const list = (json && json.models) || [];
    return list
      .filter((m) => !m.supportedGenerationMethods || m.supportedGenerationMethods.includes("generateContent"))
      .map((m) => ({ id: String(m.name || "").replace(/^models\//, ""), name: m.displayName || m.name }))
      .filter((m) => m.id);
  },

  async chat(conn, { model, system, messages, maxTokens }) {
    const contents = (messages || []).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));
    const { json } = await fetchJson(`${base(conn)}/models/${encodeURIComponent(model)}:generateContent?${keyQ(conn)}`, {
      method: "POST",
      body: {
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents,
        ...(maxTokens ? { generationConfig: { maxOutputTokens: maxTokens } } : {}),
      },
    });
    const cand = json && json.candidates && json.candidates[0];
    const parts = (cand && cand.content && cand.content.parts) || [];
    const text = parts.map((p) => p.text || "").join("");
    const u = (json && json.usageMetadata) || {};
    return {
      text,
      usage: {
        promptTokens: u.promptTokenCount || 0,
        completionTokens: u.candidatesTokenCount || 0,
        totalTokens: u.totalTokenCount || (u.promptTokenCount || 0) + (u.candidatesTokenCount || 0),
      },
    };
  },
};
