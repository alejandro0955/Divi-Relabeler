// Shared text extraction for Divi shortcode. Divi stores most page text INSIDE
// shortcode attributes (titles, subheads, button text, blurb/CTA content), not
// just between tags — so any extraction that only reads between-tag HTML misses
// the bulk of the content. Both the labeler and the SEO generator use this.

import { decodeEntities, TOKEN_RE } from "./parser";

// Attribute groups worth reading for context.
export const HEADING_ATTRS = ["title", "heading", "subhead", "subtitle"];
export const BODY_ATTRS = ["content", "quote", "description", "body"];
export const BUTTON_ATTRS = ["button_text", "button_one_text", "button_two_text"];
export const PERSON_ATTRS = ["author", "job_title", "company_name", "name", "position"];
export const IMAGE_ATTRS = ["alt", "title_text"];

// Strip markup/entities and normalize whitespace.
export function cleanText(raw: string): string {
  return decodeEntities(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/["'[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Divi percent-encodes a few characters inside attribute values.
const DIVI_PCT: Record<string, string> = {
  "%22": '"', "%91": "[", "%93": "]", "%5b": "[", "%5d": "]",
  "%26": "&", "%23": "#", "%21": "!", "%25": "%", "%3a": ":",
};
function decodeDiviAttr(v: string): string {
  return cleanText(v.replace(/%[0-9a-fA-F]{2}/g, (m) => DIVI_PCT[m.toLowerCase()] ?? m));
}

// All values of the given attributes found anywhere in `scope`, decoded.
export function collectAttr(scope: string, names: string[]): string[] {
  const out: string[] = [];
  for (const name of names) {
    const re = new RegExp(`\\b${name}="([^"]*)"`, "gi");
    let m: RegExpExecArray | null;
    while ((m = re.exec(scope)) !== null) {
      const v = decodeDiviAttr(m[1]);
      if (v.length > 1) out.push(v);
    }
  }
  return out;
}

export function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  return arr.filter((x) => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

// The ENTIRE readable content of a Divi layout, in document order: every bit of
// between-tag text interleaved with each module's attribute text (titles,
// subheads, body, buttons, image alts, author names). One line per chunk.
export function extractFullContent(shortcode: string): string {
  const parts: string[] = [];
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  let lastEnd = 0;
  while ((m = TOKEN_RE.exec(shortcode)) !== null) {
    const between = cleanText(shortcode.slice(lastEnd, m.index));
    if (between) parts.push(between);
    lastEnd = TOKEN_RE.lastIndex;
    if (m[1] !== "/") {
      const attrs = m[3];
      parts.push(
        ...collectAttr(attrs, HEADING_ATTRS),
        ...collectAttr(attrs, BODY_ATTRS),
        ...collectAttr(attrs, BUTTON_ATTRS),
        ...collectAttr(attrs, PERSON_ATTRS),
        ...collectAttr(attrs, IMAGE_ATTRS),
      );
    }
  }
  const tail = cleanText(shortcode.slice(lastEnd));
  if (tail) parts.push(tail);
  return dedupe(parts).join("\n");
}
