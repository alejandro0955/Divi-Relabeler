// Smart per-element admin-label generator.
//
// Naming convention: "<Purpose> <ElementType>", e.g.
//   Welcome Message Section / Welcome Message Row / Get Started Button.
//
// Scope (smart per-element):
//   - Each SECTION derives a purpose name from its dominant content.
//   - Rows and columns inherit their section's purpose.
//   - Modules use their OWN strong title (button text, blurb title, image alt,
//     heading, ...) when they have one; otherwise they inherit the section
//     purpose. Containers/modules with no usable text fall back to a structural
//     name (Section 2, Row 2.1, Image 3).

import {
  CONTAINERS,
  decodeEntities,
  firstHeading,
  firstText,
  getAttr,
  parseTree,
} from "./parser";
import type {
  DiviNode,
  LabelChange,
  RelabelOptions,
  RelabelResult,
  SectionDigest,
} from "./types";

// Friendly element-type names. Anything not listed is derived from the tag.
const TYPE_NAMES: Record<string, string> = {
  et_pb_section: "Section",
  et_pb_row: "Row",
  et_pb_row_inner: "Row",
  et_pb_column: "Column",
  et_pb_column_inner: "Column",
  et_pb_text: "Text",
  et_pb_button: "Button",
  et_pb_image: "Image",
  et_pb_fullwidth_image: "Image",
  et_pb_blurb: "Blurb",
  et_pb_cta: "CTA",
  et_pb_fullwidth_cta: "CTA",
  et_pb_fullwidth_header: "Header",
  et_pb_post_title: "Post Title",
  et_pb_fullwidth_post_title: "Post Title",
  et_pb_slider: "Slider",
  et_pb_fullwidth_slider: "Slider",
  et_pb_post_slider: "Post Slider",
  et_pb_slide: "Slide",
  et_pb_testimonial: "Testimonial",
  et_pb_team_member: "Team Member",
  et_pb_toggle: "Toggle",
  et_pb_accordion: "Accordion",
  et_pb_accordion_item: "Accordion Item",
  et_pb_tabs: "Tabs",
  et_pb_tab: "Tab",
  et_pb_gallery: "Gallery",
  et_pb_video: "Video",
  et_pb_video_slider: "Video Slider",
  et_pb_audio: "Audio",
  et_pb_code: "Code",
  et_pb_fullwidth_code: "Code",
  et_pb_divider: "Divider",
  et_pb_number_counter: "Number Counter",
  et_pb_circle_counter: "Circle Counter",
  et_pb_counters: "Bar Counters",
  et_pb_counter: "Bar Counter",
  et_pb_pricing_tables: "Pricing Tables",
  et_pb_pricing_table: "Pricing Table",
  et_pb_contact_form: "Contact Form",
  et_pb_signup: "Email Optin",
  et_pb_map: "Map",
  et_pb_fullwidth_map: "Map",
  et_pb_social_media_follow: "Social Follow",
  et_pb_menu: "Menu",
  et_pb_fullwidth_menu: "Menu",
  et_pb_search: "Search",
  et_pb_shop: "Shop",
  et_pb_portfolio: "Portfolio",
  et_pb_fullwidth_portfolio: "Portfolio",
  et_pb_filterable_portfolio: "Portfolio",
  et_pb_blog: "Blog",
  et_pb_sidebar: "Sidebar",
  et_pb_comments: "Comments",
  et_pb_countdown_timer: "Countdown",
  et_pb_post_nav: "Post Nav",
  et_pb_login: "Login",
};

// Attributes that carry a module's own "name", in priority order.
const MODULE_TITLE_ATTRS: Record<string, string[]> = {
  et_pb_button: ["button_text"],
  et_pb_blurb: ["title"],
  et_pb_cta: ["title"],
  et_pb_fullwidth_cta: ["title"],
  et_pb_fullwidth_header: ["title"],
  et_pb_post_title: ["title"],
  et_pb_toggle: ["title"],
  et_pb_accordion_item: ["title"],
  et_pb_tab: ["title"],
  et_pb_number_counter: ["title"],
  et_pb_circle_counter: ["title"],
  et_pb_testimonial: ["author"],
  et_pb_team_member: ["name"],
  et_pb_image: ["title_text", "alt"],
  et_pb_fullwidth_image: ["title_text", "alt"],
  et_pb_pricing_table: ["title"],
  et_pb_slide: ["heading"],
  et_pb_signup: ["title"],
  et_pb_countdown_timer: ["title"],
};

// Words that should not start, end, or extend a compact purpose phrase. Hitting
// one (after at least one real word) ends the phrase, keeping labels short.
const STOP_WORDS = new Set([
  "a", "an", "the", "our", "your", "my", "their", "its", "this", "that",
  "these", "those", "we", "i", "to", "at", "by", "from", "for", "in", "on",
  "into", "onto", "via", "of", "and", "or", "with", "&",
  // weak interrogatives — skip them as a leading word so the real topic shows
  "what", "how", "why", "when", "where", "who", "whose", "which", "whom",
]);

// Recognized section roles, ordered specific -> generic so a mixed heading
// resolves to the more meaningful label. This is what makes labels "agnostic":
// a verbatim heading collapses to the role it plays on the page.
const CANONICAL: [RegExp, string][] = [
  [/\b(pricing|prices?|plans?|packages?|tiers?)\b/i, "Pricing"],
  [/\b(faqs?|frequently asked|questions?)\b/i, "FAQ"],
  [/\b(testimonials?|reviews?|clients|customers|success stories|kind words)\b/i, "Testimonials"],
  [/\b(services?|what we do|solutions?|offerings?|capabilities)\b/i, "Services"],
  [/\b(features?|benefits?|why choose|why us)\b/i, "Features"],
  [/\b(portfolio|gallery|our work|projects?|case stud)\b/i, "Portfolio"],
  [/\b(teams?|staff|our people|leadership|meet the)\b/i, "Team"],
  [/\b(contact|get in touch|reach (us|out)|find us)\b/i, "Contact"],
  [/\b(about|who we are|our story|our mission)\b/i, "About"],
  [/\b(blog|news|articles?|latest (posts|updates))\b/i, "Blog"],
  [/\b(stats?|statistics|by the numbers|results?|milestones?)\b/i, "Stats"],
  [/\b(partners?|brands?|trusted by|as seen (on|in))\b/i, "Partners"],
  [/\b(how it works|the process|steps?|getting started)\b/i, "How It Works"],
  [/\b(terms|conditions|privacy|policy|legal|disclaimer)\b/i, "Legal"],
  [/\b(newsletter|subscribe|sign ?up|email list|stay (in|up))\b/i, "Newsletter"],
  [/\b(hero|banner)\b/i, "Hero"],
  [/\b(welcome|intro|introduction)\b/i, "Welcome"],
  [/\b(footer)\b/i, "Footer"],
];

function canonical(phrase: string): string | null {
  for (const [re, name] of CANONICAL) if (re.test(phrase)) return name;
  return null;
}

function titleCaseWord(w: string): string {
  return w ? w[0].toUpperCase() + w.slice(1) : w;
}

function typeName(tag: string): string {
  if (TYPE_NAMES[tag]) return TYPE_NAMES[tag];
  const base = tag.replace(/^et_pb_/, "").replace(/^fullwidth_/, "");
  const words = base.split("_").filter(Boolean).map(titleCaseWord);
  return words.length ? words.join(" ") : "Module";
}

// Strip markup/entities and normalize whitespace.
function cleanText(raw: string): string {
  return decodeEntities(raw)
    .replace(/<[^>]+>/g, " ")
    .replace(/["'[\]]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Divi stores most page text INSIDE shortcode attributes (titles, subheads,
// button text, blurb/CTA content), not between tags — and percent-encodes a few
// characters there. Decode and read those, or the model gets a near-empty
// digest for attribute-based modules (fullwidth headers, blurbs, CTAs…).
const DIVI_PCT: Record<string, string> = {
  "%22": '"', "%91": "[", "%93": "]", "%5b": "[", "%5d": "]",
  "%26": "&", "%23": "#", "%21": "!", "%25": "%", "%3a": ":",
};
function decodeDiviAttr(v: string): string {
  return cleanText(v.replace(/%[0-9a-fA-F]{2}/g, (m) => DIVI_PCT[m.toLowerCase()] ?? m));
}

// Title-like and body-like attributes worth reading for context.
const HEADING_ATTRS = ["title", "heading", "subhead", "subtitle"];
const BODY_ATTRS = ["content", "quote", "description", "body"];
const BUTTON_ATTRS = ["button_text", "button_one_text", "button_two_text"];
const PERSON_ATTRS = ["author", "job_title", "company_name", "name", "position"];

// All values of the given attributes found anywhere in `scope`, decoded.
function collectAttr(scope: string, names: string[]): string[] {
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

function dedupe(arr: string[]): string[] {
  const seen = new Set<string>();
  return arr.filter((x) => {
    const k = x.toLowerCase();
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

function smartCase(word: string): string {
  if (/[A-Z]/.test(word)) return word; // keep acronyms like FIU, CTA, FAQ
  return word ? word[0].toUpperCase() + word.slice(1) : word;
}

// The maximum significant words and characters a purpose phrase may have. Kept
// deliberately small so "<Purpose> <Type>" always fits Divi's Layers panel.
const PURPOSE_MAX_WORDS = 2;
const PURPOSE_MAX_CHARS = 22;

// Turn a raw bit of content into a short, role-like purpose phrase.
// `recognize` enables canonical topic mapping — used for headings and body
// text, but not for literal module titles (a "Fast Delivery" blurb should stay
// "Fast Delivery", not collapse to a generic role).
function compactPurpose(raw: string, recognize: boolean): string | null {
  const cleaned = cleanText(raw);
  if (!cleaned) return null;

  if (recognize) {
    const c = canonical(cleaned);
    if (c) return c;
  }

  // Keep only the first clause, before any title separator or parenthetical.
  const head = (cleaned.split(/\s[-–—|:•·]\s|[(:]/)[0] || cleaned).trim();
  const tokens = head.split(" ").filter(Boolean);

  const kept: string[] = [];
  for (const tok of tokens) {
    const bare = tok.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}&]+$/gu, "");
    if (!bare) continue;
    if (STOP_WORDS.has(bare.toLowerCase())) {
      if (kept.length > 0) break; // end the phrase at a connector/determiner
      continue; // skip leading stop words
    }
    kept.push(bare);
    if (kept.length >= PURPOSE_MAX_WORDS) break;
  }

  let phrase = kept.join(" ");
  if (!phrase) {
    // Everything was a stop word — fall back to the longest token.
    phrase =
      tokens
        .map((t) => t.replace(/[^\p{L}\p{N}]+/gu, ""))
        .filter(Boolean)
        .sort((a, b) => b.length - a.length)[0] || cleaned;
  }

  const arr = Array.from(phrase);
  if (arr.length > PURPOSE_MAX_CHARS) {
    const cut = arr.slice(0, PURPOSE_MAX_CHARS).join("");
    const sp = cut.lastIndexOf(" ");
    phrase = sp > PURPOSE_MAX_CHARS * 0.5 ? cut.slice(0, sp) : cut;
  }

  const out = phrase.split(" ").filter(Boolean).map(smartCase).join(" ");
  return out || null;
}

// "<Purpose> <Type>", hard-trimmed to the max length as a final safety net.
function compose(purpose: string | null, type: string, max: number): string {
  let label = purpose ? `${purpose} ${type}` : type;
  const arr = Array.from(label);
  if (arr.length > max) {
    label = arr.slice(0, Math.max(1, max - 1)).join("").replace(/\s+$/, "") + "…";
  }
  return label;
}

function sectionPurpose(node: DiviNode, content: string): string | null {
  const inner = content.slice(node.inner_start, node.inner_end);
  const raw =
    firstHeading(inner) ||
    collectAttr(inner, HEADING_ATTRS)[0] ||
    firstText(inner) ||
    collectAttr(inner, BODY_ATTRS)[0] ||
    "";
  if (!raw) return null;
  return compactPurpose(raw, true);
}

// A module's own purpose. With `attrTitlesOnly` (AI mode), only an explicit
// title attribute (button text, blurb title, image alt…) counts as distinctive;
// plain text/heading modules return null so they inherit the section's AI role,
// keeping each section's labels consistent.
function modulePurpose(
  node: DiviNode,
  content: string,
  attrTitlesOnly: boolean,
): string | null {
  for (const key of MODULE_TITLE_ATTRS[node.tag] || []) {
    const v = getAttr(node.attrs, key);
    if (v && v.trim()) return compactPurpose(v, false);
  }
  if (attrTitlesOnly) return null;
  const inner = content.slice(node.inner_start, node.inner_end);
  const h = firstHeading(inner);
  if (h) return compactPurpose(h, true);
  const t = firstText(inner);
  if (t) return compactPurpose(t, true);
  return null;
}

function buildOpenTag(node: DiviNode, label: string): string {
  let attrs = node.attrs;
  const la = `admin_label="${label}"`;
  if (/\badmin_label="[^"]*"/i.test(attrs)) {
    attrs = attrs.replace(/\badmin_label="[^"]*"/i, la);
  } else {
    attrs = attrs.replace(/\s+$/, "");
    attrs = (attrs === "" ? " " : attrs + " ") + la;
  }
  // Preserve a self-closing tag so the layout structure is unchanged.
  const close = node.selfClose ? " /" : "";
  return "[" + node.tag + attrs + close + "]";
}

type Ctx = {
  sectionPurpose: string | null;
  path: { s: number; r: number; c: number };
  counters: { sec: number };
  typeCounts: Record<string, number>;
};

function collect(
  nodes: DiviNode[],
  content: string,
  ctx: Ctx,
  out: LabelChange[],
  opts: {
    max: number;
    overwrite: boolean;
    sectionPurposes?: (string | null)[];
    sectionIndexOffset?: number;
  },
): void {
  let rowCount = 0;
  let colCount = 0;
  for (const node of nodes) {
    const tag = node.tag;
    const childCtx: Ctx = { ...ctx, path: { ...ctx.path } };
    let label: string;

    if (tag === "et_pb_section") {
      const n = ++ctx.counters.sec;
      const aiIdx = (opts.sectionIndexOffset ?? 0) + (n - 1);
      const ai = opts.sectionPurposes?.[aiIdx];
      const purpose = ai && ai.trim() ? cleanAiPurpose(ai) : sectionPurpose(node, content);
      childCtx.sectionPurpose = purpose;
      childCtx.path = { s: n, r: 0, c: 0 };
      label = purpose ? compose(purpose, "Section", opts.max) : `Section ${n}`;
    } else if (tag === "et_pb_row" || tag === "et_pb_row_inner") {
      rowCount++;
      childCtx.path = { s: ctx.path.s, r: rowCount, c: 0 };
      const type = typeName(tag);
      label = ctx.sectionPurpose
        ? compose(ctx.sectionPurpose, type, opts.max)
        : `${type} ${childCtx.path.s}.${rowCount}`;
    } else if (tag === "et_pb_column" || tag === "et_pb_column_inner") {
      colCount++;
      childCtx.path = { s: ctx.path.s, r: ctx.path.r, c: colCount };
      const type = typeName(tag);
      const letter = String.fromCharCode(64 + colCount);
      label = ctx.sectionPurpose
        ? compose(ctx.sectionPurpose, type, opts.max)
        : `${type} ${ctx.path.s}.${ctx.path.r}.${letter}`;
    } else {
      const type = typeName(tag);
      const own = modulePurpose(node, content, !!opts.sectionPurposes);
      const purpose = own || ctx.sectionPurpose;
      if (purpose) {
        label = compose(purpose, type, opts.max);
      } else {
        ctx.typeCounts[type] = (ctx.typeCounts[type] || 0) + 1;
        label = `${type} ${ctx.typeCounts[type]}`;
      }
    }

    const existing = getAttr(node.attrs, "admin_label");
    const set = opts.overwrite || !existing;
    out.push({
      start: node.open_start,
      len: node.open_len,
      newtag: buildOpenTag(node, label),
      tag,
      label,
      oldlabel: existing,
      set,
    });

    if (node.children.length) collect(node.children, content, childCtx, out, opts);
  }
}

export function relabel(content: string, options: RelabelOptions): RelabelResult {
  const max = Math.max(10, options.max || 50);
  const overwrite = !!options.overwrite;
  const tree = parseTree(content);
  const changes: LabelChange[] = [];
  const root: Ctx = {
    sectionPurpose: null,
    path: { s: 0, r: 0, c: 0 },
    counters: { sec: 0 },
    typeCounts: {},
  };
  collect(tree, content, root, changes, {
    max,
    overwrite,
    sectionPurposes: options.sectionPurposes,
    sectionIndexOffset: options.sectionIndexOffset,
  });

  const applied = changes.filter((c) => c.set);
  let out = content;
  for (const c of [...applied].sort((a, b) => b.start - a.start)) {
    out = out.slice(0, c.start) + c.newtag + out.slice(c.start + c.len);
  }
  changes.sort((a, b) => a.start - b.start);
  return { out, changes, sectionCount: root.counters.sec };
}

// Sanitize an AI-provided role name: strip markup, a trailing element-type word
// it may have added, and cap the length. Falls back to the raw string.
function cleanAiPurpose(s: string): string {
  let t = cleanText(s)
    .replace(/\s+(section|row|column|module|area|block|element)$/i, "")
    .trim();
  const arr = Array.from(t);
  if (arr.length > 28) t = arr.slice(0, 28).join("").replace(/\s+\S*$/, "");
  const out = t.split(" ").filter(Boolean).map(smartCase).join(" ");
  return out || s.trim();
}

// Summarize each column's text inside a section, so the model sees the
// structure (e.g. a row of distinct feature cards), not just one text blob.
function columnSummaries(section: DiviNode, content: string): string[] {
  const cols: string[] = [];
  const walk = (nodes: DiviNode[]): void => {
    for (const n of nodes) {
      if (n.tag === "et_pb_column" || n.tag === "et_pb_column_inner") {
        const inner = content.slice(n.inner_start, n.inner_end);
        const heading = firstHeading(inner) || collectAttr(inner, HEADING_ATTRS)[0] || "";
        const bodyParts = [firstText(inner) || "", ...collectAttr(inner, BODY_ATTRS)].filter(Boolean);
        const body = bodyParts.join(" ");
        const t = cleanText(heading && body ? `${heading} — ${body}` : heading || body);
        if (t) cols.push(t.slice(0, 140));
      }
      if (n.children.length) walk(n.children);
    }
  };
  walk(section.children);
  return cols.slice(0, 8);
}

// Build a rich, per-section description for AI naming. Sections are visited in
// document (pre-order) order — the same order relabel() counts them — so the
// returned ids line up with sectionPurposes indices.
export function buildSectionDigests(content: string): SectionDigest[] {
  const tree = parseTree(content);
  const digests: SectionDigest[] = [];
  let order = 0;

  const walk = (nodes: DiviNode[]): void => {
    for (const node of nodes) {
      if (node.tag === "et_pb_section") {
        const inner = content.slice(node.inner_start, node.inner_end);
        const tagHeadings = Array.from(
          inner.matchAll(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi),
        )
          .map((m) => `H${m[1]}: ${cleanText(m[2])}`)
          .filter((h) => h.length > 4);
        // Titles/subheads stored in attributes are the real headings on most
        // Divi pages — include them alongside any <h> tags.
        const attrHeadings = dedupe(collectAttr(inner, HEADING_ATTRS));
        const headings = dedupe([...tagHeadings, ...attrHeadings]).slice(0, 14);
        const buttons = dedupe(collectAttr(inner, BUTTON_ATTRS)).slice(0, 8);
        const body = [
          firstText(inner) || "",
          ...collectAttr(inner, BODY_ATTRS),
          dedupe(collectAttr(inner, PERSON_ATTRS)).join(", "),
        ]
          .filter(Boolean)
          .join(" ");
        const text = cleanText(body).slice(0, 700);
        digests.push({
          id: order++,
          headings,
          columns: columnSummaries(node, content),
          buttons,
          text,
          heuristic: sectionPurpose(node, content),
        });
      }
      if (node.children.length) walk(node.children);
    }
  };

  walk(tree);
  return digests;
}

// Re-export for callers that only need the friendly type name.
export { typeName, CONTAINERS };
