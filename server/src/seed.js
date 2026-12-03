import { get, run, uid, now } from "./db/index.js";

const DEPARTMENTS = [
  ["Management", "Coordination, planning and final decisions"],
  ["Research", "Information gathering, sources and evidence"],
  ["Development", "Code, builds and technical implementation"],
  ["Analysis", "Data analysis, comparisons and insights"],
  ["Security", "Risk review, safety and compliance checks"],
  ["Creative", "Ideas, writing, design and content"],
  ["Quality Assurance", "Testing, review and verification"],
  ["Marketing", "Positioning, messaging and growth"],
];

const PROVIDERS = [
  ["openai", "OpenAI", "api", "https://api.openai.com/v1"],
  ["gemini", "Google Gemini", "api", "https://generativelanguage.googleapis.com/v1beta"],
  ["claude", "Anthropic Claude", "api", "https://api.anthropic.com/v1"],
  ["deepseek", "DeepSeek", "api", "https://api.deepseek.com/v1"],
  ["custom", "Custom API Provider", "custom", null],
  ["webhook", "Custom Agent Webhook", "webhook", null],
];

export async function seed() {
  const deptCount = await get("SELECT COUNT(*) AS c FROM departments");
  if (!deptCount || deptCount.c === 0) {
    for (const [name, description] of DEPARTMENTS) {
      await run("INSERT INTO departments (id, name, description, created_at) VALUES (?, ?, ?, ?)", uid(), name, description, now());
    }
  }
  const provCount = await get("SELECT COUNT(*) AS c FROM ai_providers");
  if (!provCount || provCount.c === 0) {
    for (const [slug, name, kind, baseUrl] of PROVIDERS) {
      await run("INSERT INTO ai_providers (id, slug, name, kind, base_url, enabled, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)", uid(), slug, name, kind, baseUrl, now());
    }
  }
}
