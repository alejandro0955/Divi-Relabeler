"use client";

import { useMemo, useState } from "react";
import { Switch } from "@/components/common";
import { LabelsTab } from "@/components/LabelsTab";
import { SeoTab } from "@/components/SeoTab";
import { applyToInput, detectInput } from "@/lib/escape";
import { relabel } from "@/lib/relabel";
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

  const detected = useMemo(() => detectInput(input), [input]);

  function runRelabel() {
    if (!detected.shortcode.trim()) {
      setOutput("");
      setChanges([]);
      return;
    }
    const opts = { overwrite, max: Math.max(10, Number(maxLen) || 50) };
    const { changes: ch } = relabel(detected.shortcode, opts);
    const out = applyToInput(detected, (sc) => relabel(sc, opts).out);
    setOutput(out);
    setChanges(ch);
  }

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
              <b>Export</b>. You get a <code>.json</code> file. Open it and paste the whole thing
              below — the tool detects it automatically.
            </li>
            <li>
              Prefer shortcode? With the Divi Builder off, switch the editor to <code>Text</code> /{" "}
              <code>Code editor</code> view and copy the <code>[et_pb_section]…</code> markup instead.
            </li>
            <li>
              Click <b>Relabel</b>. Copy the <b>Output</b> (returned in the exact same format you
              pasted) and import/paste it back. Re-enable the Divi Builder — your labels now show in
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
        <button className="btn-ghost" onClick={() => setInput(EXAMPLE)}>
          Load example
        </button>
        <div className="spacer" />
        <span className={`badge ${detected.format}`} title={detected.note}>
          <span className="dot" />
          {detected.shortcode.trim() || detected.format === "json"
            ? FORMAT_LABEL[detected.format]
            : "waiting for input"}
        </span>
      </div>

      <div className="pane">
        <h2>
          <span>
            Input <span className="tag">{detected.note}</span>
          </span>
        </h2>
        <textarea
          spellCheck={false}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={`Paste raw shortcode, an escaped \\" fragment, or a full Divi portability .json export…`}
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
          onRelabel={runRelabel}
          outputFormatLabel={FORMAT_LABEL[detected.format]}
          hasInput={!!detected.shortcode.trim()}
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
