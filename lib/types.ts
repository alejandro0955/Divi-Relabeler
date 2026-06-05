// Shared types used across the relabeler, escape, and SEO modules.

export type DiviNode = {
  tag: string;
  attrs: string;
  open_start: number;
  open_len: number;
  inner_start: number;
  inner_end: number;
  children: DiviNode[];
  // Whether the tag was written self-closing, e.g. [et_pb_image ... /]. Must be
  // preserved when rewriting the tag so we don't alter the layout structure.
  selfClose: boolean;
};

export type LabelChange = {
  start: number;
  len: number;
  newtag: string;
  tag: string;
  label: string;
  oldlabel: string | null;
  set: boolean;
};

export type RelabelOptions = {
  overwrite: boolean;
  max: number;
  // AI-provided purpose name per section, indexed by section order. A non-empty
  // entry overrides the heuristic purpose for that section (and is inherited by
  // its rows/columns). null/undefined entries fall back to the heuristic.
  sectionPurposes?: (string | null)[];
  // Starting section index, so multi-layout JSON exports keep a single global
  // section numbering across separate relabel() calls.
  sectionIndexOffset?: number;
};

export type RelabelResult = {
  out: string;
  changes: LabelChange[];
  // How many sections this call processed (for advancing sectionIndexOffset).
  sectionCount: number;
};

// A description of one section, sent to the model for AI naming. Captures the
// full context — every heading, each column's text, buttons, and the body text
// — so the model can grasp the section's true purpose.
export type SectionDigest = {
  id: number;
  headings: string[];
  columns: string[];
  buttons: string[];
  text: string;
  heuristic: string | null;
};

// How the pasted content was framed when it arrived.
export type InputFormat = "raw" | "escaped" | "json";

export type DetectedInput = {
  format: InputFormat;
  // The raw Divi shortcode, ready for parsing/relabeling.
  shortcode: string;
  // Present only for the JSON format: the parsed export and the key path(s)
  // whose string value(s) hold the shortcode, so we can write the result back.
  json?: {
    parsed: unknown;
    // Dotted/indexed locations inside `parsed` that contained shortcode.
    paths: string[];
  };
  // Human-readable note about what was detected.
  note: string;
};

// ---- YOAST SEO ----

export type YoastFields = {
  focusKeyphrase: string;
  seoTitle: string;
  slug: string;
  metaDescription: string;
  synonyms: string[];
  relatedKeyphrases: string[];
  ogTitle: string;
  ogDescription: string;
};

// Which optional fields the user wants the generator to produce. The meta
// description is always generated, so it is not listed here.
export type SeoInclude = {
  focusKeyphrase: boolean;
  seoTitle: boolean;
  slug: boolean;
  ogTitle: boolean;
  ogDescription: boolean;
};

export type AssessmentRating = "good" | "ok" | "bad";

export type Assessment = {
  id: string;
  rating: AssessmentRating;
  text: string;
};

export type YoastAnalysis = {
  assessments: Assessment[];
  score: { good: number; ok: number; bad: number };
  stats: {
    words: number;
    titleChars: number;
    titlePixels: number;
    metaChars: number;
    metaPixels: number;
    keyphraseDensity: number;
    keyphraseCount: number;
    fleschReadingEase: number;
  };
};

export type PageText = {
  // Plain text of the whole page (shortcodes + HTML stripped).
  text: string;
  // Headings in document order, with their level.
  headings: { level: number; text: string }[];
  // Alt text found on images.
  imageAlts: string[];
  // Link hrefs found in the content.
  links: string[];
  // First meaningful paragraph of body text.
  firstParagraph: string;
  // Text under an "overview"/"summary" heading, when the page has one. This is
  // usually the best whole-page description, so SEO generation prefers it.
  overview: string;
  wordCount: number;
};
