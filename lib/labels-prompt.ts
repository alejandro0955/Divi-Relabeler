// Builds the chat messages that ask the model to name each section's role,
// so admin labels are consistent across the whole page.

import type { ChatMessage } from "./openrouter";
import type { SectionDigest } from "./types";

// "detailed thinking off" keeps Nemotron from leaking reasoning before the JSON.
const SYSTEM = "detailed thinking off";

function describe(s: SectionDigest): string {
  const lines: string[] = [`[id ${s.id}]`];
  if (s.headings.length) lines.push(`  headings: ${s.headings.map((h) => `"${h}"`).join(" | ")}`);
  if (s.columns.length) lines.push(`  columns (${s.columns.length}): ${s.columns.map((c) => `"${c}"`).join(" | ")}`);
  if (s.buttons.length) lines.push(`  buttons: ${s.buttons.map((b) => `"${b}"`).join(", ")}`);
  if (s.text) lines.push(`  text: "${s.text}"`);
  if (s.heuristic) lines.push(`  (rough guess: ${s.heuristic})`);
  if (!s.headings.length && !s.text && !s.buttons.length && !s.columns.length) {
    lines.push("  (no readable content — likely a spacer/divider; use a generic role)");
  }
  return lines.join("\n");
}

export function buildLabelMessages(sections: SectionDigest[]): ChatMessage[] {
  const list = sections.map(describe).join("\n");

  const user = `You are naming the SECTIONS of a WordPress (Divi) page so an editor can recognize them in the Layers panel. Give each section a ROLE name that captures its true purpose on the page.

How to decide each role:
- Read ALL of the section's content together — every heading, each column's text, the buttons, and the body text — and infer what the section is actually FOR, not just the first word you see.
- When the columns hold several distinct items (e.g. service cards, features, steps), name the section after the collective theme (Services, Features, Process), not one card.
- Prefer a specific, descriptive role over a vague one when the content supports it (e.g. "Mentorship Program" or "Admissions Steps" rather than just "Program").

Rules:
- 1-4 words, Title Case, a noun phrase. Common roles: Hero, Welcome, About, Services, Features, Benefits, Pricing, Testimonials, FAQ, Team, Gallery, Portfolio, Process, Stats, Partners, Call To Action, Newsletter, Contact, Footer — but use a more specific phrase when it better fits the content.
- Be CONSISTENT across the page: use the same vocabulary and level of generality for similar sections, and reuse a role only when two sections genuinely play the same role.
- Do NOT include the word "Section", any numbers, or punctuation.
- Give every listed id exactly one role.

Sections:
${list}

Output requirements (critical):
- Reply with ONE minified JSON object and nothing else — no explanation, no reasoning, no markdown.
- Keys are the section ids as strings; values are the role names.
- Example: {"0":"Hero","1":"Services","2":"Pricing"}
- Your entire reply must start with "{" and end with "}".`;

  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: user },
  ];
}

export const RETRY_DIRECTIVE =
  'Your previous reply was not valid JSON. Reply again with ONLY one minified JSON object mapping each section id (as a string key) to its role name — no reasoning, no markdown, no extra text. Start with "{" and end with "}".';

// Turn the model's id->role object into an array indexed by section order,
// with null for any section it skipped (so the heuristic fills the gap).
export function normalizeLabelMap(
  raw: Record<string, unknown>,
  count: number,
): (string | null)[] {
  const out: (string | null)[] = [];
  for (let i = 0; i < count; i++) {
    const v = raw[String(i)];
    out.push(typeof v === "string" && v.trim() ? v.trim() : null);
  }
  return out;
}
