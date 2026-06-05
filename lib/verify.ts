// Sanity check: prove the relabeled output differs from the original ONLY by
// admin_label attributes — i.e. no content, styles, settings, or structure were
// touched. Used both as a UI trust indicator and in tests.

import { detectInput } from "./escape";

// Remove every admin_label attribute (and the whitespace introduced when one is
// appended) and normalize trailing space before a closing bracket, so two
// shortcode strings can be compared for "did anything BUT admin_label change".
export function stripAdminLabels(s: string): string {
  return s
    .replace(/\s*\badmin_label="[^"]*"/gi, "")
    .replace(/\s+\]/g, "]");
}

export type VerifyResult = {
  ok: boolean;
  // Number of admin_label attributes before/after (for context).
  before: number;
  after: number;
};

function countLabels(s: string): number {
  return (s.match(/\badmin_label="[^"]*"/gi) || []).length;
}

// True when `output` differs from the original Divi shortcode only by
// admin_label attributes. Works for raw, escaped, and JSON output: the output's
// shortcode is re-extracted (JSON parsed / unescaped) before comparison, so the
// JSON re-serialization itself is ignored — only the layout content is checked.
export function onlyAdminLabelsChanged(originalShortcode: string, output: string): VerifyResult {
  const after = detectInput(output).shortcode;
  return {
    ok: stripAdminLabels(originalShortcode) === stripAdminLabels(after),
    before: countLabels(originalShortcode),
    after: countLabels(after),
  };
}
