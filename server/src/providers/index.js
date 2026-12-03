import { createOpenAiCompatible } from "./openaiCompatible.js";
import { claudeAdapter } from "./claude.js";
import { geminiAdapter } from "./gemini.js";
import { webhookAdapter } from "./webhook.js";

// Provider adapter registry, keyed by ai_providers.slug.
// Every adapter exposes: listModels(conn) and chat(conn, {...}).
// conn = { apiKey, baseUrl } with baseUrl already resolved (connection
// override first, then the provider default).
const ADAPTERS = {
  openai: createOpenAiCompatible("https://api.openai.com/v1"),
  deepseek: createOpenAiCompatible("https://api.deepseek.com/v1"),
  custom: createOpenAiCompatible(null),
  claude: claudeAdapter,
  gemini: geminiAdapter,
  webhook: webhookAdapter,
};

export function getAdapter(slug) {
  return ADAPTERS[slug] || null;
}

// Test a connection end to end. Returns { models } on success; throws a
// readable Error on failure. Webhooks are tested with a ping event instead
// of a model list.
export async function testConnection(slug, conn) {
  const adapter = getAdapter(slug);
  if (!adapter) throw new Error(`No adapter registered for provider "${slug}".`);
  if (slug === "webhook") {
    if (!conn.baseUrl) throw new Error("Webhook URL is missing.");
    await adapter.ping(conn);
    return { models: [] };
  }
  if (!conn.apiKey) throw new Error("API key is missing.");
  if (slug === "custom" && !conn.baseUrl) throw new Error("Base URL is required for a custom provider.");
  const models = await adapter.listModels(conn);
  return { models };
}
