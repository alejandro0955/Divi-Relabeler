"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Switch } from "@/components/common";
import { LabelsTab } from "@/components/LabelsTab";
import { SeoTab } from "@/components/SeoTab";
import { applyToInput, detectInput } from "@/lib/escape";
import { buildSectionDigests, relabel } from "@/lib/relabel";
import { onlyAdminLabelsChanged, type VerifyResult } from "@/lib/verify";
import type { LabelChange } from "@/lib/types";

const EXAMPLE = `[et_pb_section fb_built="1" _builder_version="4.20"]
  [et_pb_row _builder_version="4.20"]
    [et_pb_column type="4_4"]
      [et_pb_text _builder_version="4.20"]<h2>Welcome to Acme Co.</h2><p>We build great things for growing teams.</p>[/et_pb_text]
      [et_pb_button button_text="Get Started" button_url="/start" _builder_version="4.20"][/et_pb_button]
    [/et_pb_column]
  [/et_pb_row]
[/et_pb_section]
[et_pb_section fb_built="1" admin_label="KEEP ME" _builder_version="4.20"]
  [et_pb_row]
    [et_pb_column type="1_2"]
      [et_pb_blurb title="Fast Delivery" _builder_version="4.20"]<p>Ships in 2 days.</p>[/et_pb_blurb]
    [/et_pb_column]
    [et_pb_column type="1_2"]
      [et_pb_image src="https://example.com/img/team-photo.png" alt="Our team" _builder_version="4.20"][/et_pb_image]
    [/et_pb_column]
  [/et_pb_row]
[/et_pb_section]`;

const FORMAT_LABEL: Record<string, string> = {
  raw: "raw shortcode",
  escaped: "escaped fragment",
  json: "full JSON export",
};

export default function Page() {
  const [input, setInput] = useState("");
  const [overwrite, setOverwrite] = useState(false);
  const [maxLen, setMaxLen] = useState(40);
  const [output, setOutput] = useState("");
  const [changes, setChanges] = useState<LabelChange[]>([]);
  const [tab, setTab] = useState<"labels" | "seo">("labels");
  const [fileName, setFileName] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [aiEnabled, setAiEnabled] = useState<boolean | null>(null);
  const [aiNaming, setAiNaming] = useState(false);
  const [aiNameError, setAiNameError] = useState("");
  const [verified, setVerified] = useState<VerifyResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const detected = useMemo(() => detectInput(input), [input]);

  useEffect(() => {
    let alive = true;
    fetch("/api/seo")
      .then((r) => r.json())
      .then((d) => alive && setAiEnabled(!!d.enabled))
      .catch(() => alive && setAiEnabled(false));
    return () => {
      alive = false;
    };
  }, []);

  // Ask the model for a consistent role name per section, then relabel with
  // those purposes (rows/columns/modules inherit them as usual).
  async function nameWithAI() {
    const sc = detected.shortcode;
    if (!sc.trim()) return;
    const digests = buildSectionDigests(sc);
    if (!digests.length) {
      setAiNameError("No Divi sections found to name.");
      return;
    }
    setAiNaming(true);
    setAiNameError("");
    setVerified(null);
    try {
      const res = await fetch("/api/labels", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sections: digests }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || `Request failed (${res.status}).`);
      const map = (data.labels || {}) as Record<string, string>;
      const purposes = digests.map((d) => map[String(d.id)] ?? null);
      const opts = { overwrite, max: Math.max(10, Number(maxLen) || 50) };

      // Apply per layout with a running section offset so multi-layout JSON
      // exports keep a single global section numbering.
      let secBase = 0;
      const out = applyToInput(detected, (s) => {
        const r = relabel(s, { ...opts, sectionPurposes: purposes, sectionIndexOffset: secBase });
        secBase += r.sectionCount;
        return r.out;
      });
      const { changes: ch } = relabel(sc, { ...opts, sectionPurposes: purposes });
      setOutput(out);
      setChanges(ch);
      // Sanity check: confirm the output only differs from the input by labels.
      setVerified(onlyAdminLabelsChanged(sc, out));
    } catch (e) {
      setAiNameError(e instanceof Error ? e.message : "Failed to name sections with AI.");
    } finally {
      setAiNaming(false);
    }
  }

  async function loadFile(file: File) {
    try {
      const text = await file.text();
      setInput(text);
      setFileName(file.name);
    } catch {
      /* ignore unreadable files */
    }
  }

  // Output download naming: reuse the uploaded file's name with a "-relabeled"
  // suffix, and pick the extension from the detected format.
  const downloadExt = detected.format === "json" ? "json" : "txt";
  const downloadMime = detected.format === "json" ? "application/json" : "text/plain";
  const downloadName = fileName
    ? `${fileName.replace(/\.[^.]+$/, "")}-relabeled.${downloadExt}`
    : `divi-relabeled.${downloadExt}`;

  return (
    <div className="wrap">
      <header>
        <p className="eyebrow">Divi 4 · Portability utility</p>
        <h1>
          Divi Relabeler <em>+ SEO</em>
        </h1>
        <p className="sub">
          Paste a Divi page — raw shortcode, an escaped <code>\&quot;</code> fragment, or a full
          portability JSON export. The tool unescapes it, names every section, row, column and module
          (<em>Purpose + Element type</em>), re-escapes it for re-import, and generates Yoast-ready SEO
          content. Everything except the optional AI step runs in your browser.
        </p>

        <details className="help">
          <summary>How to get the code out of (and back into) your dashboard</summary>
          <ol>
            <li>
              In WordPress, edit the page → Divi → <b>Portability</b> (the up/down arrow icon) →{" "}
              <b>Export</b>. You get a <code>.json</code> file. <b>Upload</b> it below (or drag it onto
              the input, or paste the contents) — the tool detects it automatically.
            </li>
            <li>
              Prefer shortcode? With the Divi Builder off, switch the editor to <code>Text</code> /{" "}
              <code>Code editor</code> view and copy the <code>[et_pb_section]…</code> markup instead.
            </li>
            <li>
              Click <b>Relabel</b>, then <b>Download</b> the <b>Output</b> as a <code>.json</code> (or
              copy it) — returned in the exact same format you pasted — and re-import it via Divi →
              Portability → <b>Import</b>. Re-enable the Divi Builder — your labels now show in
              Wireframe / Layers view.
            </li>
            <li>
              Switch to the <b>YOAST SEO</b> tab to generate a focus keyphrase, SEO title, slug and
              meta description for the page, then paste them into the Yoast box on the same page.
            </li>
          </ol>
        </details>
      </header>

      <div className="controls">
        <Switch
          checked={overwrite}
          onChange={setOverwrite}
          label="Overwrite existing labels"
          title="When off, labels you already set by hand are left untouched."
        />
        <label className="ctl">
          Max label length
          <input
            type="number"
            value={maxLen}
            min={10}
            max={120}
            onChange={(e) => setMaxLen(Number(e.target.value))}
          />
        </label>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.txt,application/json,text/plain"
          style={{ display: "none" }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) loadFile(f);
            e.target.value = "";
          }}
        />
        <button className="btn-ghost" onClick={() => fileRef.current?.click()}>
          Upload .json
        </button>
        <button
          className="btn-ghost"
          onClick={() => {
            setInput(EXAMPLE);
            setFileName(null);
          }}
        >
          Load example
        </button>
        <div className="spacer" />
        {fileName && (
          <span className="counter" title="Loaded file">
            {fileName}
          </span>
        )}
        <span className={`badge ${detected.format}`} title={detected.note}>
          <span className="dot" />
          {detected.shortcode.trim() || detected.format === "json"
            ? FORMAT_LABEL[detected.format]
            : "waiting for input"}
        </span>
      </div>

      <div
        className={`pane${dragging ? " dragover" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          const f = e.dataTransfer.files?.[0];
          if (f) loadFile(f);
        }}
      >
        <h2>
          <span>
            Input <span className="tag">{detected.note}</span>
          </span>
          <span className="tag">drop a .json file anywhere here</span>
        </h2>
        <textarea
          spellCheck={false}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Paste raw shortcode, an escaped \\" fragment, or a full Divi portability .json export — or drop a .json file here…`}
        />
      </div>

      <div className="tabs">
        <button className={`tab${tab === "labels" ? " active" : ""}`} onClick={() => setTab("labels")}>
          Admin Labels
        </button>
        <button className={`tab${tab === "seo" ? " active" : ""}`} onClick={() => setTab("seo")}>
          YOAST SEO
        </button>
      </div>

      {tab === "labels" ? (
        <LabelsTab
          output={output}
          changes={changes}
          onNameWithAI={nameWithAI}
          aiNaming={aiNaming}
          aiNameError={aiNameError}
          aiEnabled={aiEnabled}
          verified={verified}
          outputFormatLabel={FORMAT_LABEL[detected.format]}
          hasInput={!!detected.shortcode.trim()}
          downloadName={downloadName}
          downloadMime={downloadMime}
        />
      ) : (
        <SeoTab shortcode={detected.shortcode} />
      )}

      <footer>
        <b>Labels</b> condense each section&apos;s topic into a short role name (Welcome, Services,
        Pricing, FAQ…), inherited by its rows and columns; modules with their own title (button text,
        blurb title, image alt…) use that instead, then the element type is appended — kept short enough
        to read in the Layers panel. <b>Re-import safety:</b> JSON exports round-trip through a real JSON
        parse/serialize, so quotes and slashes are escaped exactly the way Divi expects. Back up before
        bulk edits and test one page first.
      </footer>
    </div>
  );
}
