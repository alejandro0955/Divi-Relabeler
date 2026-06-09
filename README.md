# Divi Relabeler + SEO

A Next.js web app that turns the messy parts of Divi page maintenance into three clicks:

1. **Relabel** every section, row, column and module with clean, human admin labels using a
   `Purpose + Element type` convention (e.g. _Welcome Message Section_, _Get Started Button_).
2. **Unescape / re-escape** Divi **portability JSON** exports automatically, so you can paste the whole
   `.json` in, relabel it, and paste it straight back into Divi for re-import.
3. **Generate Yoast-ready SEO** — focus keyphrase, SEO title, slug and meta description — that follows
   Yoast's guidelines, with a live red/orange/green analysis of the result.

This replaces the original single `divi-relabeler.html` file.

---

## What it does

### AI admin labels
- **Name with AI** is the labeling action. The model reads each section's full context — every heading,
  each column's text, the buttons, and the body text — and assigns a single, consistent **role** to the
  section (Hero, Services, Pricing, Testimonials…). For a row of distinct cards it names the collective
  theme (e.g. _Services_), not one card.
- **Rows, columns and plain text modules inherit** that role; **buttons, blurbs and images keep their own
  distinctive titles** (button text, blurb title, image alt). The friendly element type (Section, Row,
  Column, Text, Button, Image…) is appended → `Hero Section`, `Hero Row`, `Get Started Button`.
- A consistent, content-aware **heuristic** still runs underneath as the fallback for any section the
  model skips, and for the SEO keyphrase suggestion. Elements with no usable text fall back to a
  structural name (`Section 2`, `Row 2.1`, `Image 3`).
- "Overwrite existing labels" and "Max label length" are configurable. Needs `OPENROUTER_API_KEY`.
- **Sanity check:** after relabeling, the app verifies the output differs from the input **only by
  `admin_label` attributes** — your content, styles, settings and structure are provably untouched — and
  shows a green ✓ (or a red warning if anything else changed). Self-closing tags like `[et_pb_image … /]`
  are preserved exactly.

### Format detection & round-trip
Paste any of these — the app auto-detects which and returns the **same** format:

| You paste | What happens |
| --- | --- |
| **Raw shortcode** `[et_pb_section]…` | Relabeled directly. |
| **Escaped fragment** `…title=\"x\"…` | Unescaped → relabeled → re-escaped (`\"`, `\/`). |
| **Full portability JSON** `{ "context": "et_builder", "data": {…} }` | JSON-parsed (auto-unescape) → every layout inside relabeled → re-serialized minified with escaped slashes, exactly how Divi exports it. |

### Yoast SEO
- **Generate with AI**: extracts the **entire** page content — every heading, paragraph, button and
  attribute-stored text (titles, subheads, blurb/CTA copy), in document order — and sends all of it to
  a free NVIDIA model on OpenRouter, which returns a focus keyphrase, SEO title, slug, meta description
  and Open Graph fields based on the whole page (not a clipped excerpt). The UI shows how many words it
  read.
- **Per-field toggles**: pick exactly which fields to generate — focus keyphrase, SEO title, slug, OG
  title, OG description. Toggling one off hides it and skips its generation. The meta description is
  always generated.
- **Live Yoast analysis**: keyphrase in title/meta/slug/intro/subheadings, keyphrase density, title &
  meta length (chars + pixels), content length, image alt, links, Flesch reading ease, sentence length
  and transition words — each rated good / ok / bad. Edit any field and the checks update instantly.
- A Google-style search preview.

---

## Run locally

```bash
npm install
cp .env.example .env.local   # then fill in OPENROUTER_API_KEY (optional)
npm run dev
```

Open http://localhost:3000. The relabeler and Yoast checks work immediately; the **Generate with AI**
button needs an OpenRouter key (see below).

---

## Environment variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `OPENROUTER_API_KEY` | for AI generation | Free key from <https://openrouter.ai/keys>. |
| `OPENROUTER_MODEL` | no | Model id. Defaults to `nvidia/llama-3.3-nemotron-super-49b-v1:free`. |
| `OPENROUTER_SITE_URL` | no | Your deployed URL, sent to OpenRouter for attribution. |
| `OPENROUTER_SITE_NAME` | no | Display name for OpenRouter's dashboard. |

The key is read **only** on the server (in `app/api/seo/route.ts`) and is never sent to the browser.

### Choosing a model
All of these are free on OpenRouter; swap via `OPENROUTER_MODEL`:

- `nvidia/llama-3.3-nemotron-super-49b-v1:free` — **default**, balanced, reliable JSON output.
- `nvidia/nemotron-3-super-120b-a12b:free` — newer, larger mixture-of-experts.
- `nvidia/llama-3.1-nemotron-ultra-253b-v1:free` — most capable, slower.
- `nvidia/nemotron-nano-9b-v2:free` — fastest, lighter quality.

---

## Deploy to Vercel

1. Push this folder to a Git repo (GitHub/GitLab/Bitbucket).
2. In Vercel, **Add New → Project** and import the repo. Framework preset auto-detects **Next.js** —
   no build settings to change.
3. Add the environment variables above under **Settings → Environment Variables** (at minimum
   `OPENROUTER_API_KEY` if you want AI generation). Set `OPENROUTER_SITE_URL` to your `*.vercel.app`
   URL.
4. **Deploy.**

Or from the CLI:

```bash
npm i -g vercel
vercel            # preview
vercel --prod     # production
```

No `vercel.json` is needed — Vercel builds Next.js automatically. The SEO route runs as a Node serverless
function with `maxDuration = 60` to allow for free-tier model latency.

---

## Project structure

```
app/
  layout.tsx          Root layout + fonts
  page.tsx            Main UI: shared input, upload/download, format detection, tabs
  globals.css         Theme + components
  api/seo/route.ts    OpenRouter SEO generation (POST) + capability check (GET)
  api/labels/route.ts OpenRouter section-role naming (POST)
components/
  LabelsTab.tsx       Relabel output + AI naming + change summary
  SeoTab.tsx          SEO fields, meters, preview, Yoast analysis
  common.tsx          Switch, CopyButton, DownloadButton, RatingDot
lib/
  parser.ts           Divi shortcode tokenizer + tree
  relabel.ts          Smart per-element labeling + AI section purposes + digests
  escape.ts           Raw / escaped / JSON detection + round-trip
  yoast.ts            Text extraction + Yoast-style analysis
  openrouter.ts       Server-side OpenRouter client
  seo-prompt.ts       SEO prompt builder + result normalizer
  labels-prompt.ts    Section-naming prompt builder + normalizer
  types.ts            Shared types
```

---

## Notes & safety
- Always back up before pasting changes across many pages, and test one page first.
- The tool only rewrites `admin_label` attributes; it never touches your content, styles or settings.
- AI output is a starting point — review titles/descriptions before publishing.
