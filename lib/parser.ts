// Divi shortcode tokenizer + tree builder.
// Ported from the original single-file tool and made environment-agnostic
// (no DOM dependency) so it runs in the browser and in Next.js route handlers.

import type { DiviNode } from "./types";

export const CONTAINERS = new Set([
  "et_pb_section",
  "et_pb_row",
  "et_pb_row_inner",
  "et_pb_column",
  "et_pb_column_inner",
]);

// Matches an opening, closing, or self-closing Divi shortcode token.
//   [et_pb_section ...]      open
//   [/et_pb_section]         close
//   [et_pb_image ... /]      self-close
export const TOKEN_RE = /\[(\/?)(et_pb_[a-z0-9_]+)((?:[^[\]])*?)(\/?)\]/gi;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  hellip: "…",
  rsquo: "’",
  lsquo: "‘",
  ldquo: "“",
  rdquo: "”",
  trade: "™",
  copy: "©",
  reg: "®",
};

// Decode the HTML entities Divi commonly emits, without needing a DOM.
export function decodeEntities(s: string): string {
  if (!s || s.indexOf("&") === -1) return s;
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, body: string) => {
    if (body[0] === "#") {
      const code =
        body[1] === "x" || body[1] === "X"
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      if (!Number.isNaN(code)) {
        try {
          return String.fromCodePoint(code);
        } catch {
          return m;
        }
      }
      return m;
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named !== undefined ? named : m;
  });
}

// Read a single quoted attribute value out of a shortcode attribute string.
export function getAttr(attrs: string, key: string): string | null {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const m = attrs.match(new RegExp("\\b" + escaped + '="([^"]*)"', "i"));
  return m ? m[1] : null;
}

// First heading (h1-h6) text inside an HTML fragment, tags stripped.
export function firstHeading(html: string): string | null {
  const m = html.match(/<h[1-6][^>]*>([\s\S]*?)<\/h[1-6]>/i);
  if (m) {
    const t = m[1].replace(/<[^>]+>/g, "").trim();
    return t || null;
  }
  return null;
}

// First run of meaningful text, shortcodes and tags stripped.
export function firstText(html: string): string | null {
  const s = html
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s || null;
}

// Parse a Divi shortcode string into a nested node tree.
export function parseTree(content: string): DiviNode[] {
  const roots: DiviNode[] = [];
  const stack: DiviNode[] = [];
  TOKEN_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TOKEN_RE.exec(content)) !== null) {
    const isClose = m[1] === "/";
    const tag = m[2].toLowerCase();
    const attrs = m[3];
    const selfClose = m[4] === "/";
    const start = m.index;
    const end = TOKEN_RE.lastIndex;
    if (isClose) {
      for (let i = stack.length - 1; i >= 0; i--) {
        if (stack[i].tag === tag) {
          stack[i].inner_end = start;
          stack.length = i;
          break;
        }
      }
      continue;
    }
    const node: DiviNode = {
      tag,
      attrs,
      open_start: start,
      open_len: end - start,
      inner_start: end,
      inner_end: end,
      children: [],
      selfClose,
    };
    (stack.length ? stack[stack.length - 1].children : roots).push(node);
    if (!selfClose) stack.push(node);
  }
  return roots;
}
