// Minimal server-side OpenRouter client. Reads credentials from the
// environment so the API key is never exposed to the browser.

export const DEFAULT_MODEL = "nvidia/llama-3.3-nemotron-super-49b-v1:free";

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export function hasOpenRouterKey(): boolean {
  return Boolean(process.env.OPENROUTER_API_KEY);
}

export function activeModel(): string {
  return process.env.OPENROUTER_MODEL?.trim() || DEFAULT_MODEL;
}

export async function callOpenRouter(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number; model?: string } = {},
): Promise<string> {
  const key = process.env.OPENROUTER_API_KEY;
  if (!key) {
    throw new Error(
      "OPENROUTER_API_KEY is not set. Add it in Vercel → Settings → Environment Variables (or .env.local for local dev).",
    );
  }
  const model = opts.model || activeModel();

  const headers: Record<string, string> = {
    Authorization: `Bearer ${key}`,
    "Content-Type": "application/json",
  };
  if (process.env.OPENROUTER_SITE_URL) headers["HTTP-Referer"] = process.env.OPENROUTER_SITE_URL;
  headers["X-Title"] = process.env.OPENROUTER_SITE_NAME || "Divi Relabeler";

  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages,
      temperature: opts.temperature ?? 0.4,
      max_tokens: opts.maxTokens ?? 1200,
      // Suppress reasoning tokens for models that support the unified flag;
      // ignored by models that don't. Keeps the response to just the answer.
      reasoning: { enabled: false },
    }),
  });

  if (!res.ok) {
    let detail = "";
    try {
      const body = await res.json();
      detail = body?.error?.message || JSON.stringify(body);
    } catch {
      detail = await res.text().catch(() => "");
    }
    throw new Error(`OpenRouter ${res.status}: ${detail || res.statusText}`);
  }

  const data = await res.json();
  const content: string | undefined = data?.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("OpenRouter returned no content. Try again or pick a different OPENROUTER_MODEL.");
  }
  return content;
}

// Robustly pull a JSON object out of a model response that may contain
// reasoning blocks, code fences, or trailing prose. Reasoning models put the
// real answer LAST, so we collect every top-level {...} and return the last
// one that parses.
export function extractJsonObject<T = unknown>(text: string): T {
  let s = text.replace(/<think>[\s\S]*?<\/think>/gi, "");
  s = s.replace(/```(?:json)?/gi, "").replace(/```/g, "");

  const candidates: string[] = [];
  let depth = 0;
  let start = -1;
  let inStr = false;
  let escaped = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inStr) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === "{") {
      if (depth === 0) start = i;
      depth++;
    } else if (ch === "}") {
      if (depth > 0) {
        depth--;
        if (depth === 0 && start >= 0) {
          candidates.push(s.slice(start, i + 1));
          start = -1;
        }
      }
    }
  }

  for (let i = candidates.length - 1; i >= 0; i--) {
    try {
      return JSON.parse(candidates[i]) as T;
    } catch {
      // try the next-most-recent candidate
    }
  }
  throw new Error("No valid JSON object found in model response.");
}
