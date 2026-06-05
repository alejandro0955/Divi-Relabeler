// Detects how Divi shortcode was pasted in and round-trips it back out.
//
// Three shapes are supported, auto-detected:
//   1. "raw"     - plain shortcode:  [et_pb_section ...] ... [/et_pb_section]
//   2. "escaped" - a JSON string fragment with \" quotes (what you see when you
//                  copy the value out of a Divi portability export by hand)
//   3. "json"    - a full Divi portability export object, where the shortcode
//                  lives as string value(s) (usually under `data`).
//
// For "json" we JSON.parse (which unescapes automatically), relabel the
// shortcode value(s) in place, and JSON.stringify back (which re-escapes),
// matching Divi's native slash-escaped, minified format so it re-imports.

import type { DetectedInput } from "./types";

// A string is treated as a Divi layout when it has both an opening and a
// closing et_pb tag. Preset/option strings contain "et_pb_" fragments but no
// closing tags, so this safely skips them.
export function isShortcodeString(s: string): boolean {
  return s.indexOf("[et_pb_") !== -1 && s.indexOf("[/et_pb_") !== -1;
}

// Turn JSON string-escape sequences back into their literal characters.
// Single pass: each match consumes the backslash + the escaped char, so
// sequences like \\\" decode correctly to \".
export function jsonUnescape(s: string): string {
  return s.replace(/\\(["\\/bfnrt]|u[0-9a-fA-F]{4})/g, (m, e: string) => {
    switch (e[0]) {
      case '"':
        return '"';
      case "\\":
        return "\\";
      case "/":
        return "/";
      case "b":
        return "\b";
      case "f":
        return "\f";
      case "n":
        return "\n";
      case "r":
        return "\r";
      case "t":
        return "\t";
      case "u":
        return String.fromCharCode(parseInt(e.slice(1), 16));
      default:
        return m;
    }
  });
}

// Escape a string so it is safe to drop back inside JSON double quotes.
// Backslashes first so we don't double-escape the ones we add. Forward slashes
// are escaped by default to match Divi's exported `\/` style.
export function jsonEscape(s: string, escapeSlash = true): string {
  let out = s
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\f/g, "\\f")
    // eslint-disable-next-line no-control-regex
    .replace(/[\b]/g, "\\b");
  if (escapeSlash) out = out.replace(/\//g, "\\/");
  return out;
}

type Found = { path: string; value: string };

function collectShortcodes(value: unknown, base: string, acc: Found[]): void {
  if (typeof value === "string") {
    if (isShortcodeString(value)) acc.push({ path: base || "(root)", value });
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => collectShortcodes(v, `${base}[${i}]`, acc));
    return;
  }
  if (value && typeof value === "object") {
    for (const k of Object.keys(value as Record<string, unknown>)) {
      const next = base ? `${base}.${k}` : k;
      collectShortcodes((value as Record<string, unknown>)[k], next, acc);
    }
  }
}

function deepTransform(
  value: unknown,
  transform: (sc: string) => string,
): unknown {
  if (typeof value === "string") {
    return isShortcodeString(value) ? transform(value) : value;
  }
  if (Array.isArray(value)) {
    return value.map((v) => deepTransform(v, transform));
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(value as Record<string, unknown>)) {
      out[k] = deepTransform((value as Record<string, unknown>)[k], transform);
    }
    return out;
  }
  return value;
}

// Re-serialize a parsed export the way Divi does: minified, with forward
// slashes escaped. json_decode accepts this on re-import.
function formatJson(obj: unknown): string {
  return JSON.stringify(obj).replace(/\//g, "\\/");
}

export function detectInput(input: string): DetectedInput {
  const trimmed = input.trim();
  if (!trimmed) {
    return { format: "raw", shortcode: "", note: "Paste Divi content to begin." };
  }

  // Try JSON first. A full export, a JSON array, or even a single quoted+escaped
  // string will all parse here and unescape automatically.
  let parsed: unknown;
  let parsedOk = false;
  if (trimmed[0] === "{" || trimmed[0] === "[" || trimmed[0] === '"') {
    try {
      parsed = JSON.parse(trimmed);
      parsedOk = true;
    } catch {
      parsedOk = false;
    }
  }

  if (parsedOk) {
    const found: Found[] = [];
    collectShortcodes(parsed, "", found);
    if (found.length > 0) {
      const where =
        found.length === 1
          ? `Divi portability JSON · layout at ${found[0].path}`
          : `Divi portability JSON · ${found.length} layouts`;
      return {
        format: "json",
        shortcode: found.map((f) => f.value).join("\n\n"),
        json: { parsed, paths: found.map((f) => f.path) },
        note: where,
      };
    }
    // Valid JSON but nothing relabelable.
    return {
      format: "json",
      shortcode: "",
      json: { parsed, paths: [] },
      note: "Valid JSON, but no Divi shortcode found inside it.",
    };
  }

  // Not JSON. Escaped fragment if it carries literal backslash escapes
  // (\" quotes, \/ slashes, or \\) — what you see copying a value out of a
  // portability export by hand.
  if (/\\["\\/]/.test(trimmed) && trimmed.indexOf("[et_pb_") !== -1) {
    return {
      format: "escaped",
      shortcode: jsonUnescape(trimmed),
      note: "Escaped shortcode fragment — will be unescaped, then re-escaped.",
    };
  }

  if (trimmed.indexOf("[et_pb_") !== -1) {
    return { format: "raw", shortcode: trimmed, note: "Raw Divi shortcode." };
  }

  return {
    format: "raw",
    shortcode: trimmed,
    note: "No Divi shortcode detected — output may be empty.",
  };
}

// Apply a shortcode transform and re-frame the result in the original format.
export function applyToInput(
  detected: DetectedInput,
  transform: (shortcode: string) => string,
): string {
  switch (detected.format) {
    case "json": {
      if (!detected.json) return "";
      const next = deepTransform(detected.json.parsed, transform);
      return formatJson(next);
    }
    case "escaped":
      return jsonEscape(transform(detected.shortcode));
    case "raw":
    default:
      return transform(detected.shortcode);
  }
}
