// Shared types used across the relabeler, escape, and SEO modules.

export type DiviNode = {
  tag: string;
  attrs: string;
  open_start: number;
  open_len: number;
  inner_start: number;
  inner_end: number;
  children: DiviNode[];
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

export type RelabelResult = {
  out: string;
  changes: LabelChange[];
};

export type RelabelOptions = {
  overwrite: boolean;
  max: number;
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
