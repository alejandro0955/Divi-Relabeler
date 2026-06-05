// Builds the chat messages that ask the model for Yoast-compliant SEO content.

import type { ChatMessage } from "./openrouter";
import type { SeoInclude } from "./types";

export const ALL_INCLUDED: SeoInclude = {
  focusKeyphrase: true,
  seoTitle: true,
  slug: true,
  ogTitle: true,
  ogDescription: true,
};

export type SeoRequest = {
  headings: { level: number; text: string }[];
  firstParagraph: string;
  text: string;
  // The page's overview/summary block, if one exists. Strongly preferred as the
  // basis for the keyphrase and meta description.
  overview?: string;
  keyphraseHint?: string;
  language?: string;
  include?: SeoInclude;
};

export type SeoResult = {
  focusKeyphrase: string;
  seoTitle: string;
  slug: string;
  metaDescription: string;
  synonyms: string[];
  relatedKeyphrases: string[];
  ogTitle: string;
  ogDescription: string;
};

// "detailed thinking off" disables Nemotron's chain-of-thought so we get the
// JSON directly instead of a reasoning preamble. For Llama-Nemotron models the
// switch only fires reliably when the system message is EXACTLY this phrase, so
// all task instructions live in the user message.
const SYSTEM = "detailed thinking off";

function clip(s: string, n: number): string {
  return s.length > n ? s.slice(0, n) + "…" : s;
}

// Build only the rules for the fields the user asked for. Guidance is phrased as
// targets, not exact counts, so the model doesn't "count out loud" and leak
// reasoning instead of JSON.
function buildRules(inc: SeoInclude): { rules: string; keys: string[] } {
  const rules: string[] = [];
  const keys: string[] = [];

  if (inc.focusKeyphrase) {
    rules.push(
      "- focusKeyphrase: the SPECIFIC main topic of this exact page — a 2-4 word phrase a real person would type into Google. Name the actual subject, product, service, or program (e.g. \"continuing education programs\", not \"education\"). Never a single generic word; never the brand name alone.",
    );
    keys.push("focusKeyphrase");
  }
  if (inc.seoTitle) {
    rules.push(
      `- seoTitle: compelling and click-worthy, ${inc.focusKeyphrase ? "with the focus keyphrase at the front, " : ""}around 55 characters and never longer than 60.`,
    );
    keys.push("seoTitle");
  }
  if (inc.slug) {
    rules.push(
      `- slug: lowercase words joined by single hyphens, ${inc.focusKeyphrase ? "containing the keyphrase, " : ""}stop words dropped, 3-6 words, no leading or trailing hyphen.`,
    );
    keys.push("slug");
  }
  // metaDescription is always generated.
  rules.push(
    `- metaDescription: a complete summary of what the WHOLE page is about and what the visitor will find or can do — cover the page's primary purpose and main offerings, not just the first sentence. Around 150 characters, never longer than 156.${inc.focusKeyphrase ? " Include the focus keyphrase once, naturally." : ""} Active voice, lead with the benefit, end with a call to action, no double quotes.`,
  );
  keys.push("metaDescription");
  if (inc.ogTitle) {
    rules.push("- ogTitle: a social-share title, max 60 characters.");
    keys.push("ogTitle");
  }
  if (inc.ogDescription) {
    rules.push("- ogDescription: a social-share description that summarizes the page, max 200 characters.");
    keys.push("ogDescription");
  }

  const rulesText = `You are an expert SEO copywriter for the Yoast SEO plugin in WordPress. Produce metadata that scores green in Yoast.

Generate ONLY these fields:
${rules.join("\n")}

If a PAGE OVERVIEW is provided below, it best describes the whole page — base the focus keyphrase and meta description primarily on it, then refine with the headings and body. Use only the page content provided; do not invent facts, prices, or claims.`;

  return { rules: rulesText, keys };
}

export function buildSeoMessages(req: SeoRequest): ChatMessage[] {
  const inc = req.include ?? ALL_INCLUDED;
  const { rules, keys } = buildRules(inc);

  const headingList = req.headings
    .slice(0, 14)
    .map((h) => `H${h.level}: ${h.text}`)
    .join("\n");

  const overviewBlock = req.overview?.trim()
    ? `PAGE OVERVIEW (best summary of the whole page — prioritize this):\n${clip(req.overview.trim(), 1000)}\n\n`
    : "";

  const hint =
    inc.focusKeyphrase && req.keyphraseHint?.trim()
      ? `Suggested focus keyphrase (refine to be more specific if you can): ${req.keyphraseHint.trim()}\n`
      : "";

  const outputDirective = `Output requirements (critical):
- Reply with ONE minified JSON object and nothing else.
- Do NOT explain, do NOT count characters, do NOT show any reasoning or working.
- Your entire reply must start with "{" and end with "}".
- Use exactly these keys: ${keys.join(", ")}.`;

  const user = `${rules}

--- PAGE CONTENT ---
${hint}Output language: ${req.language?.trim() || "English"}

${overviewBlock}Headings (in order):
${headingList || "(none)"}

Introduction paragraph:
${clip(req.firstParagraph || "(none)", 600)}

Body text excerpt:
${clip(req.text || "(none)", 2600)}
--- END PAGE CONTENT ---

${outputDirective}`;

  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: user },
  ];
}

// A blunt follow-up used to retry when the first reply was not valid JSON.
export const RETRY_DIRECTIVE =
  'Your previous reply was not valid JSON. Reply again with ONLY one minified JSON object — no reasoning, no character counts, no markdown, no extra text. Start with "{" and end with "}".';

// Trim to a hard character cap at a word boundary (so the model overshooting
// can never produce a title/description that exceeds Yoast's limits).
function clampWords(s: string, max: number): string {
  if (Array.from(s).length <= max) return s;
  const cut = s.slice(0, max);
  const lastSpace = cut.lastIndexOf(" ");
  return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut).replace(/[\s.,;:|\-–—]+$/, "");
}

// Coerce whatever the model returned into a clean, well-typed, Yoast-safe result.
export function normalizeSeoResult(raw: Record<string, unknown>): SeoResult {
  const str = (v: unknown): string => (typeof v === "string" ? v.trim() : "");
  const arr = (v: unknown): string[] =>
    Array.isArray(v)
      ? v.map((x) => (typeof x === "string" ? x.trim() : "")).filter(Boolean).slice(0, 6)
      : typeof v === "string"
        ? v.split(/[,;]/).map((x) => x.trim()).filter(Boolean)
        : [];

  const seoTitle = clampWords(str(raw.seoTitle), 60);
  const metaDescription = clampWords(str(raw.metaDescription).replace(/"/g, ""), 156);

  return {
    focusKeyphrase: str(raw.focusKeyphrase),
    seoTitle,
    slug: str(raw.slug)
      .toLowerCase()
      .replace(/['"]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, ""),
    metaDescription,
    synonyms: arr(raw.synonyms),
    relatedKeyphrases: arr(raw.relatedKeyphrases),
    ogTitle: clampWords(str(raw.ogTitle) || seoTitle, 60),
    ogDescription: clampWords(str(raw.ogDescription) || metaDescription, 200),
  };
}
