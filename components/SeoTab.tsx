"use client";

import { useEffect, useMemo, useState } from "react";
import { CopyButton, Switch } from "./common";
import { analyze, extractPageText, suggestKeyphrase } from "@/lib/yoast";
import { extractFullContent } from "@/lib/content";
import type { AssessmentRating, SeoInclude, YoastFields } from "@/lib/types";

const EMPTY: YoastFields = {
  focusKeyphrase: "",
  seoTitle: "",
  slug: "",
  metaDescription: "",
  synonyms: [],
  relatedKeyphrases: [],
  ogTitle: "",
  ogDescription: "",
};

const DEFAULT_INCLUDE: SeoInclude = {
  focusKeyphrase: true,
  seoTitle: true,
  slug: true,
  ogTitle: true,
  ogDescription: true,
};

function titleRating(n: number): AssessmentRating {
  if (n < 30) return n === 0 ? "bad" : "ok";
  if (n > 60) return "bad";
  return "good";
}
function metaRating(n: number): AssessmentRating {
  if (n === 0) return "bad";
  if (n < 120 || n > 156) return "ok";
  return "good";
}

export function SeoTab({ shortcode }: { shortcode: string }) {
  const [fields, setFields] = useState<YoastFields>(EMPTY);
  const [include, setInclude] = useState<SeoInclude>(DEFAULT_INCLUDE);
  const [ai, setAi] = useState<{ enabled: boolean; model: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const page = useMemo(() => extractPageText(shortcode), [shortcode]);
  const fullContent = useMemo(() => extractFullContent(shortcode), [shortcode]);
  const analysis = useMemo(() => analyze(page, fields), [page, fields]);
  const contentWords = fullContent ? fullContent.split(/\s+/).filter(Boolean).length : 0;

  useEffect(() => {
    let alive = true;
    fetch("/api/seo")
      .then((r) => r.json())
      .then((d) => alive && setAi({ enabled: !!d.enabled, model: d.model || "" }))
      .catch(() => alive && setAi({ enabled: false, model: "" }));
    return () => {
      alive = false;
    };
  }, []);

  const hasContent = page.wordCount > 0 || page.headings.length > 0;

  function update<K extends keyof YoastFields>(key: K, value: YoastFields[K]) {
    setFields((f) => ({ ...f, [key]: value }));
  }

  // Toggling a field off hides it and clears its value so it can't be generated
  // or counted in the analysis.
  function toggleInclude(key: keyof SeoInclude) {
    const turningOff = include[key];
    setInclude((p) => ({ ...p, [key]: !p[key] }));
    if (turningOff) setFields((f) => ({ ...f, [key]: "" }));
  }

  async function generate() {
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/seo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: fullContent,
          keyphraseHint: include.focusKeyphrase
            ? fields.focusKeyphrase.trim() || suggestKeyphrase(page)
            : undefined,
          include,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status}).`);
      const g = (data.fields || {}) as Partial<YoastFields>;
      setFields((f) => ({
        ...f,
        metaDescription: g.metaDescription ?? f.metaDescription,
        ...(include.focusKeyphrase ? { focusKeyphrase: g.focusKeyphrase ?? "" } : {}),
        ...(include.seoTitle ? { seoTitle: g.seoTitle ?? "" } : {}),
        ...(include.slug ? { slug: g.slug ?? "" } : {}),
        ...(include.ogTitle ? { ogTitle: g.ogTitle ?? "" } : {}),
        ...(include.ogDescription ? { ogDescription: g.ogDescription ?? "" } : {}),
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to generate SEO content.");
    } finally {
      setLoading(false);
    }
  }

  if (!hasContent) {
    return (
      <div className="card">
        <div className="body">
          <div className="empty">
            Paste your Divi content in the <b style={{ color: "var(--text)" }}>Input</b> box above —
            the SEO generator reads its overview, headings and text to build Yoast-ready metadata.
          </div>
        </div>
      </div>
    );
  }

  const titleLen = Array.from(fields.seoTitle).length;
  const metaLen = Array.from(fields.metaDescription).length;
  const tRating = titleRating(titleLen);
  const mRating = metaRating(metaLen);

  return (
    <div className="seo-grid">
      {/* LEFT: generator + fields */}
      <div className="card">
        <div className="head">
          <span>YOAST SEO fields</span>
          {ai && (
            <span className="counter" title="AI model">
              {ai.enabled ? `AI · ${ai.model.split("/").pop()}` : "AI off"}
            </span>
          )}
        </div>
        <div className="body">
          <div className="toggles">
            <span className="toggles-label">Generate</span>
            <Switch
              checked={include.focusKeyphrase}
              onChange={() => toggleInclude("focusKeyphrase")}
              label="Focus keyphrase"
            />
            <Switch
              checked={include.seoTitle}
              onChange={() => toggleInclude("seoTitle")}
              label="SEO title"
            />
            <Switch checked={include.slug} onChange={() => toggleInclude("slug")} label="Slug" />
            <Switch
              checked={include.ogTitle}
              onChange={() => toggleInclude("ogTitle")}
              label="OG title"
            />
            <Switch
              checked={include.ogDescription}
              onChange={() => toggleInclude("ogDescription")}
              label="OG description"
            />
          </div>

          <div className="context-row" style={{ marginBottom: 16 }}>
            <button
              className="btn-go"
              onClick={generate}
              disabled={loading || (ai ? !ai.enabled : true)}
              title={ai && !ai.enabled ? "Set OPENROUTER_API_KEY to enable AI generation" : ""}
            >
              {loading ? <span className="spin" /> : null}
              {loading ? "Generating…" : "Generate with AI ✦"}
            </button>
            {contentWords > 0 && (
              <span className="counter good" title="The model receives the full page content, not an excerpt">
                ✓ reads full page · {contentWords} words
              </span>
            )}
          </div>

          {ai && !ai.enabled && (
            <p className="note warn">
              AI generation is off. Add <code>OPENROUTER_API_KEY</code> in your environment to enable it.
              The Yoast checks below still work on anything you type.
            </p>
          )}
          {error && <p className="err">{error}</p>}

          {include.focusKeyphrase && (
            <Field
              label="Focus keyphrase"
              value={fields.focusKeyphrase}
              onChange={(v) => update("focusKeyphrase", v)}
              placeholder="specific topic, 2–4 words"
            />
          )}

          {include.seoTitle && (
            <div className="field">
              <label>
                <span>SEO title</span>
                <span className={`counter ${tRating}`}>
                  {titleLen}/60 · {analysis.stats.titlePixels}px
                </span>
              </label>
              <input
                value={fields.seoTitle}
                onChange={(e) => update("seoTitle", e.target.value)}
                placeholder="Keyphrase near the front, under 60 characters"
              />
              <div className={`meter ${tRating}`}>
                <span style={{ width: `${Math.min(100, (titleLen / 60) * 100)}%` }} />
              </div>
            </div>
          )}

          {include.slug && (
            <Field
              label="Slug"
              value={fields.slug}
              onChange={(v) => update("slug", v)}
              placeholder="lowercase-keyphrase-words"
            />
          )}

          <div className="field">
            <label>
              <span>Meta description</span>
              <span className={`counter ${mRating}`}>{metaLen}/156</span>
            </label>
            <textarea
              className="fi"
              rows={3}
              value={fields.metaDescription}
              onChange={(e) => update("metaDescription", e.target.value)}
              placeholder="A full summary of the page, 120–156 characters, ending with a call to action"
            />
            <div className={`meter ${mRating}`}>
              <span style={{ width: `${Math.min(100, (metaLen / 156) * 100)}%` }} />
            </div>
          </div>

          {include.ogTitle && (
            <Field
              label="Open Graph title"
              value={fields.ogTitle}
              onChange={(v) => update("ogTitle", v)}
              placeholder="social share title"
            />
          )}
          {include.ogDescription && (
            <div className="field">
              <label>
                <span>Open Graph description</span>
                <CopyButton text={fields.ogDescription} label="Copy" className="btn-ghost copy" />
              </label>
              <textarea
                className="fi"
                rows={2}
                value={fields.ogDescription}
                onChange={(e) => update("ogDescription", e.target.value)}
                placeholder="social share description"
              />
            </div>
          )}
        </div>
      </div>

      {/* RIGHT: preview + assessments */}
      <div>
        <div className="card" style={{ marginBottom: 18 }}>
          <div className="head">
            <span>Search preview</span>
          </div>
          <div className="body">
            <div className="preview">
              <div className="p-url">
                example.com<span style={{ opacity: 0.6 }}> › {fields.slug || "your-page"}</span>
              </div>
              <div className="p-title">{fields.seoTitle || "Your SEO title appears here"}</div>
              <div className="p-desc">
                {fields.metaDescription ||
                  "Your meta description appears here. Generate or write 120–156 characters that summarize the whole page."}
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <div className="head">
            <span>Yoast analysis</span>
            <span className="score">
              <span>
                <span className="bdot good" /> {analysis.score.good}
              </span>
              <span>
                <span className="bdot ok" /> {analysis.score.ok}
              </span>
              <span>
                <span className="bdot bad" /> {analysis.score.bad}
              </span>
            </span>
          </div>
          <div className="body">
            <ul className="assess">
              {analysis.assessments.map((as, i) => (
                <li key={i}>
                  <span className={`bdot ${as.rating}`} />
                  <span>{as.text}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <div className="field">
      <label>
        <span>{label}</span>
        <CopyButton text={value} label="Copy" className="btn-ghost copy" />
      </label>
      <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />
    </div>
  );
}
