// Heuristic YOAST-style SEO + readability analysis.
//
// Extracts the page's real text (from Divi text modules and module attributes)
// and scores a set of SEO fields against Yoast's published guidelines. Runs
// entirely client-side; no API key required. It is the validation layer that
// proves the generated content follows the rules.

import { decodeEntities } from "./parser";
import { collectAttr, dedupe, extractFullContent, HEADING_ATTRS } from "./content";
import type {
  Assessment,
  AssessmentRating,
  PageText,
  YoastAnalysis,
  YoastFields,
} from "./types";

const STOPWORDS = new Set([
  "a", "about", "above", "after", "again", "all", "am", "an", "and", "any",
  "are", "as", "at", "be", "because", "been", "before", "being", "below",
  "between", "both", "but", "by", "can", "did", "do", "does", "doing", "down",
  "during", "each", "few", "for", "from", "further", "had", "has", "have",
  "having", "he", "her", "here", "hers", "him", "his", "how", "i", "if", "in",
  "into", "is", "it", "its", "just", "me", "more", "most", "my", "no", "nor",
  "not", "now", "of", "off", "on", "once", "only", "or", "other", "our", "out",
  "over", "own", "s", "same", "she", "so", "some", "such", "t", "than", "that",
  "the", "their", "them", "then", "there", "these", "they", "this", "those",
  "through", "to", "too", "under", "until", "up", "very", "was", "we", "were",
  "what", "when", "where", "which", "while", "who", "whom", "why", "will",
  "with", "you", "your", "yours",
]);

const TRANSITION_WORDS = new Set([
  "accordingly", "additionally", "also", "although", "an", "and", "another",
  "as", "because", "before", "besides", "but", "consequently", "conversely",
  "earlier", "finally", "first", "firstly", "for", "further", "furthermore",
  "hence", "however", "indeed", "instead", "later", "likewise", "meanwhile",
  "moreover", "nevertheless", "next", "nonetheless", "overall", "previously",
  "rather", "second", "secondly", "similarly", "since", "so", "still", "subsequently",
  "such", "then", "therefore", "third", "thirdly", "though", "thus", "ultimately",
  "unless", "until", "whereas", "while",
]);

// Rough per-character pixel widths for a Google-snippet-ish font, used to
// estimate the title/description widths Yoast reports.
function pixelWidth(str: string): number {
  let w = 0;
  for (const ch of str) {
    if (" iljt.,:;'|!".includes(ch)) w += 3.2;
    else if ("fr()[]/\\".includes(ch)) w += 4.5;
    else if ("mwMW".includes(ch)) w += 11;
    else if (ch >= "A" && ch <= "Z") w += 8.5;
    else if (ch >= "0" && ch <= "9") w += 7;
    else w += 6.8;
  }
  return Math.round(w);
}

function countSyllables(word: string): number {
  word = word.toLowerCase().replace(/[^a-z]/g, "");
  if (word.length <= 3) return word ? 1 : 0;
  word = word.replace(/(?:[^laeiouy]es|ed|[^laeiouy]e)$/, "");
  word = word.replace(/^y/, "");
  const m = word.match(/[aeiouy]{1,2}/g);
  return m ? m.length : 1;
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// ---------------------------------------------------------------------------

// Pull readable text, headings, image alts, and links out of Divi shortcode.
export function extractPageText(shortcode: string): PageText {
  const headings: { level: number; text: string }[] = [];
  const headingRe = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  let hm: RegExpExecArray | null;
  while ((hm = headingRe.exec(shortcode)) !== null) {
    const text = decodeEntities(hm[2].replace(/<[^>]+>/g, "")).trim();
    if (text) headings.push({ level: Number(hm[1]), text });
  }

  const imageAlts: string[] = [];
  const altRe = /\b(?:alt|title_text)="([^"]*)"/gi;
  let am: RegExpExecArray | null;
  while ((am = altRe.exec(shortcode)) !== null) {
    const t = decodeEntities(am[1]).trim();
    if (t) imageAlts.push(t);
  }
  const imgAltRe = /<img[^>]*\balt="([^"]*)"[^>]*>/gi;
  while ((am = imgAltRe.exec(shortcode)) !== null) {
    const t = decodeEntities(am[1]).trim();
    if (t) imageAlts.push(t);
  }

  const links: string[] = [];
  const linkRe = /\b(?:href|button_url|url)="([^"]+)"/gi;
  let lm: RegExpExecArray | null;
  while ((lm = linkRe.exec(shortcode)) !== null) {
    const u = lm[1].trim();
    if (u && !u.startsWith("#") && u !== "|") links.push(u);
  }

  // Replace shortcode tokens with newlines, leaving the inner HTML behind.
  const html = shortcode.replace(/\[[^\]]*\]/g, "\n");

  const paragraphs: string[] = [];
  const pRe = /<p[^>]*>([\s\S]*?)<\/p>/gi;
  let pm: RegExpExecArray | null;
  while ((pm = pRe.exec(html)) !== null) {
    const t = decodeEntities(pm[1].replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
    if (t) paragraphs.push(t);
  }

  // Titles/subheads stored in attributes are the real headings on most Divi
  // pages — add them so subheading/keyphrase checks aren't blind.
  for (const t of dedupe(collectAttr(shortcode, HEADING_ATTRS))) {
    if (!headings.some((h) => h.text === t)) headings.push({ level: 2, text: t });
  }

  // The whole page's readable content (between-tag text + every attribute), so
  // word count, density and keyphrase checks reflect the full page.
  const text = extractFullContent(shortcode).replace(/\n+/g, " ").replace(/\s+/g, " ").trim();
  const firstParagraph = paragraphs[0] || text.split(/(?<=[.!?])\s+/)[0] || text.slice(0, 200);
  const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
  const overview = extractOverview(html);

  return { text, headings, imageAlts, links, firstParagraph, overview, wordCount };
}

// Find the text under an "overview"/"summary" heading (or, failing that, an
// "introduction"/"about" heading). That block is usually the best whole-page
// description, so SEO generation should lead with it.
function extractOverview(html: string): string {
  const hRe = /<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi;
  const marks: { text: string; start: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = hRe.exec(html)) !== null) {
    marks.push({
      text: decodeEntities(m[2].replace(/<[^>]+>/g, "")).trim(),
      start: m.index,
      end: hRe.lastIndex,
    });
  }
  if (!marks.length) return "";

  const grab = (i: number): string => {
    const next = i + 1 < marks.length ? marks[i + 1].start : html.length;
    return decodeEntities(html.slice(marks[i].end, next).replace(/<[^>]+>/g, " "))
      .replace(/\s+/g, " ")
      .trim();
  };

  const strong = /\b(overview|summary|at a glance|in summary|tl;dr)\b/i;
  const weak = /\b(introduction|about)\b/i;
  for (const re of [strong, weak]) {
    for (let i = 0; i < marks.length; i++) {
      if (re.test(marks[i].text)) {
        const t = grab(i);
        if (t.length > 40) return t;
      }
    }
  }
  return "";
}

// Frequency-based keyphrase suggestion (fallback + hint for the AI prompt).
export function suggestKeyphrase(page: PageText): string {
  const words = page.text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOPWORDS.has(w));
  if (!words.length) {
    return (page.headings[0]?.text || "").toLowerCase().split(/\s+/).slice(0, 3).join(" ");
  }

  const bigrams = new Map<string, number>();
  for (let i = 0; i < words.length - 1; i++) {
    const bg = `${words[i]} ${words[i + 1]}`;
    bigrams.set(bg, (bigrams.get(bg) || 0) + 1);
  }
  const unigrams = new Map<string, number>();
  for (const w of words) unigrams.set(w, (unigrams.get(w) || 0) + 1);

  const headingText = page.headings.map((h) => h.text.toLowerCase()).join(" ");
  const score = (phrase: string, count: number) =>
    count + (headingText.includes(phrase) ? 3 : 0);

  let best = "";
  let bestScore = 0;
  for (const [bg, c] of bigrams) {
    if (c < 2 && !headingText.includes(bg)) continue;
    const sc = score(bg, c) + 0.5; // slight bias toward 2-word phrases
    if (sc > bestScore) {
      bestScore = sc;
      best = bg;
    }
  }
  if (!best) {
    for (const [ug, c] of unigrams) {
      const sc = score(ug, c);
      if (sc > bestScore) {
        bestScore = sc;
        best = ug;
      }
    }
  }
  return best;
}

// ---------------------------------------------------------------------------

function rate(rating: AssessmentRating, id: string, text: string): Assessment {
  return { id, rating, text };
}

export function analyze(page: PageText, fields: YoastFields): YoastAnalysis {
  const a: Assessment[] = [];
  const keyphrase = (fields.focusKeyphrase || "").trim();
  const kpLower = keyphrase.toLowerCase();
  const title = fields.seoTitle || "";
  const meta = fields.metaDescription || "";
  const slug = fields.slug || "";

  const textLower = page.text.toLowerCase();
  const kpRe = keyphrase ? new RegExp(escapeRe(kpLower), "gi") : null;
  const keyphraseCount = kpRe ? (textLower.match(kpRe)?.length ?? 0) : 0;
  const density = page.wordCount ? (keyphraseCount / page.wordCount) * 100 : 0;

  // Focus keyphrase ------------------------------------------------------
  if (!keyphrase) {
    a.push(rate("bad", "keyphrase", "No focus keyphrase set."));
  } else {
    const kpWords = kpLower.split(/\s+/).filter(Boolean).length;
    a.push(rate("good", "keyphrase", `Focus keyphrase set: “${keyphrase}”.`));
    if (kpWords > 4) {
      a.push(rate("ok", "keyphraseLength", `Keyphrase is ${kpWords} words — consider shortening to 4 or fewer.`));
    } else {
      a.push(rate("good", "keyphraseLength", "Keyphrase length is good."));
    }
  }

  // SEO title ------------------------------------------------------------
  const titleChars = Array.from(title).length;
  const titlePixels = pixelWidth(title);
  if (!title) {
    a.push(rate("bad", "titleWidth", "SEO title is empty."));
  } else if (titleChars < 30 || titlePixels < 280) {
    a.push(rate("ok", "titleWidth", `SEO title is short (${titleChars} chars). Use the available space.`));
  } else if (titleChars > 60 || titlePixels > 580) {
    a.push(rate("bad", "titleWidth", `SEO title is too long (${titleChars} chars) and may be truncated.`));
  } else {
    a.push(rate("good", "titleWidth", `SEO title width is good (${titleChars} chars).`));
  }
  if (keyphrase && title) {
    const idx = title.toLowerCase().indexOf(kpLower);
    if (idx === -1) {
      a.push(rate("bad", "keyphraseInTitle", "Focus keyphrase is not in the SEO title."));
    } else if (idx <= Math.max(10, title.length * 0.4)) {
      a.push(rate("good", "keyphraseInTitle", "Keyphrase is in the SEO title, near the start."));
    } else {
      a.push(rate("ok", "keyphraseInTitle", "Keyphrase is in the SEO title — move it nearer the front."));
    }
  }

  // Meta description -----------------------------------------------------
  const metaChars = Array.from(meta).length;
  const metaPixels = pixelWidth(meta);
  if (!meta) {
    a.push(rate("bad", "metaLength", "Meta description is empty."));
  } else if (metaChars < 120) {
    a.push(rate("ok", "metaLength", `Meta description is short (${metaChars} chars). Aim for 120–156.`));
  } else if (metaChars > 156) {
    a.push(rate("ok", "metaLength", `Meta description is long (${metaChars} chars) and may be truncated.`));
  } else {
    a.push(rate("good", "metaLength", `Meta description length is good (${metaChars} chars).`));
  }
  if (keyphrase && meta) {
    a.push(
      meta.toLowerCase().includes(kpLower)
        ? rate("good", "keyphraseInMeta", "Keyphrase appears in the meta description.")
        : rate("bad", "keyphraseInMeta", "Keyphrase is not in the meta description."),
    );
  }

  // Slug -----------------------------------------------------------------
  if (!slug) {
    a.push(rate("ok", "slug", "No slug set."));
  } else {
    if (keyphrase) {
      const slugWords = new Set(slug.toLowerCase().split(/[-_/]+/).filter(Boolean));
      const kpContent = kpLower.split(/\s+/).filter((w) => !STOPWORDS.has(w));
      const hit = kpContent.length > 0 && kpContent.every((w) => slugWords.has(w));
      a.push(
        hit
          ? rate("good", "keyphraseInSlug", "Keyphrase appears in the slug.")
          : rate("ok", "keyphraseInSlug", "Keyphrase words are not all in the slug."),
      );
    }
    const clean = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
    a.push(
      clean
        ? rate("good", "slugFormat", "Slug is clean (lowercase, hyphen-separated).")
        : rate("ok", "slugFormat", "Slug should be lowercase words separated by hyphens."),
    );
  }

  // Content --------------------------------------------------------------
  if (page.wordCount < 300) {
    a.push(rate("bad", "contentLength", `Content is ${page.wordCount} words — aim for 300+.`));
  } else {
    a.push(rate("good", "contentLength", `Content length is good (${page.wordCount} words).`));
  }

  if (keyphrase) {
    a.push(
      page.firstParagraph.toLowerCase().includes(kpLower)
        ? rate("good", "keyphraseInIntro", "Keyphrase appears in the introduction.")
        : rate("ok", "keyphraseInIntro", "Keyphrase is not in the first paragraph."),
    );

    if (density === 0) {
      a.push(rate("bad", "density", "Keyphrase does not appear in the content."));
    } else if (density < 0.5) {
      a.push(rate("ok", "density", `Keyphrase density is ${density.toFixed(1)}% (${keyphraseCount}×) — a little low.`));
    } else if (density > 3) {
      a.push(rate("bad", "density", `Keyphrase density is ${density.toFixed(1)}% — over-optimized.`));
    } else {
      a.push(rate("good", "density", `Keyphrase density is good (${density.toFixed(1)}%, ${keyphraseCount}×).`));
    }

    const subs = page.headings.filter((h) => h.level >= 2);
    if (subs.length) {
      const withKp = subs.filter((h) => h.text.toLowerCase().includes(kpLower)).length;
      a.push(
        withKp > 0
          ? rate("good", "keyphraseInSubheadings", `Keyphrase appears in ${withKp} subheading(s).`)
          : rate("ok", "keyphraseInSubheadings", "Keyphrase is not in any subheading."),
      );
    }
  }

  // Images & links -------------------------------------------------------
  if (page.imageAlts.length) {
    const withKp = keyphrase
      ? page.imageAlts.some((alt) => alt.toLowerCase().includes(kpLower))
      : false;
    a.push(
      !keyphrase
        ? rate("good", "imageAlt", `Images have alt text (${page.imageAlts.length}).`)
        : withKp
          ? rate("good", "imageAlt", "An image alt attribute contains the keyphrase.")
          : rate("ok", "imageAlt", "No image alt text contains the keyphrase."),
    );
  }
  if (page.links.length) {
    a.push(rate("good", "links", `Content contains ${page.links.length} link(s).`));
  } else {
    a.push(rate("ok", "links", "No links found — add relevant internal/outbound links."));
  }

  // Readability ----------------------------------------------------------
  let fleschReadingEase = 0;
  const sentences = page.text.split(/(?<=[.!?])\s+/).filter((s) => /[a-z]/i.test(s));
  if (sentences.length && page.wordCount) {
    const syllables = page.text
      .split(/\s+/)
      .reduce((sum, w) => sum + countSyllables(w), 0);
    const flesch =
      206.835 -
      1.015 * (page.wordCount / sentences.length) -
      84.6 * (syllables / page.wordCount);
    const fre = Math.max(0, Math.min(100, Math.round(flesch)));
    fleschReadingEase = fre;
    if (fre >= 60) {
      a.push(rate("good", "flesch", `Reading ease is ${fre} (easy to read).`));
    } else if (fre >= 50) {
      a.push(rate("ok", "flesch", `Reading ease is ${fre} (fairly difficult).`));
    } else {
      a.push(rate("bad", "flesch", `Reading ease is ${fre} (hard to read).`));
    }

    const longSentences = sentences.filter((s) => s.split(/\s+/).filter(Boolean).length > 20).length;
    const longPct = (longSentences / sentences.length) * 100;
    a.push(
      longPct <= 25
        ? rate("good", "sentenceLength", "Sentence length is good.")
        : rate("ok", "sentenceLength", `${Math.round(longPct)}% of sentences are over 20 words.`),
    );

    const withTransition = sentences.filter((s) =>
      s.toLowerCase().split(/\s+/).some((w) => TRANSITION_WORDS.has(w.replace(/[^a-z]/g, ""))),
    ).length;
    const transPct = (withTransition / sentences.length) * 100;
    a.push(
      transPct >= 30
        ? rate("good", "transition", "Good use of transition words.")
        : rate("ok", "transition", `Only ${Math.round(transPct)}% of sentences use transition words (aim 30%+).`),
    );
  } else {
    a.push(rate("ok", "flesch", "Not enough text to assess readability."));
  }

  const score = {
    good: a.filter((x) => x.rating === "good").length,
    ok: a.filter((x) => x.rating === "ok").length,
    bad: a.filter((x) => x.rating === "bad").length,
  };

  return {
    assessments: a,
    score,
    stats: {
      words: page.wordCount,
      titleChars,
      titlePixels,
      metaChars,
      metaPixels,
      keyphraseDensity: Number(density.toFixed(2)),
      keyphraseCount,
      fleschReadingEase,
    },
  };
}
