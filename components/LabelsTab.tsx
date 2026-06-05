"use client";

import { CopyButton, DownloadButton } from "./common";
import type { LabelChange } from "@/lib/types";
import type { VerifyResult } from "@/lib/verify";

export function LabelsTab({
  output,
  changes,
  onNameWithAI,
  aiNaming,
  aiNameError,
  aiEnabled,
  verified,
  outputFormatLabel,
  hasInput,
  downloadName,
  downloadMime,
}: {
  output: string;
  changes: LabelChange[];
  onNameWithAI: () => void;
  aiNaming: boolean;
  aiNameError: string;
  aiEnabled: boolean | null;
  verified: VerifyResult | null;
  outputFormatLabel: string;
  hasInput: boolean;
  downloadName: string;
  downloadMime: string;
}) {
  const applied = changes.filter((c) => c.set).length;

  return (
    <div>
      <div className="controls">
        <span className="ctl">
          The model reads each section&apos;s headings, columns and text, names its role, and applies
          consistent <b style={{ color: "var(--text)", margin: "0 4px" }}>Role + Element type</b> labels
          (e.g. “Welcome Section”, “Pricing Row”, “Get Started Button”).
        </span>
        <div className="spacer" />
        <button
          className="btn-go"
          onClick={onNameWithAI}
          disabled={!hasInput || aiNaming || aiEnabled === false}
          title={
            aiEnabled === false
              ? "Set OPENROUTER_API_KEY to enable AI naming"
              : "Let the model name every section's role consistently"
          }
        >
          {aiNaming ? "Naming…" : "Name with AI ✦"}
        </button>
      </div>
      {aiEnabled === false && (
        <p className="note warn" style={{ marginTop: -4 }}>
          AI naming is off. Add <code>OPENROUTER_API_KEY</code> in your environment to enable it.
        </p>
      )}
      {aiNameError && <p className="err">{aiNameError}</p>}
      {verified && (
        <p className={verified.ok ? "note verified" : "err"} style={{ marginTop: -2 }}>
          {verified.ok
            ? `✓ Sanity check passed — only admin_label attributes changed (${verified.before} → ${verified.after}). Content, styles and settings are untouched.`
            : "⚠ Sanity check: the output differs from the input by more than admin_label attributes. Do not paste this back — please report it."}
        </p>
      )}

      <div className="pane" style={{ minHeight: 300 }}>
        <h2>
          <span>
            Output <span className="tag">{outputFormatLabel}</span>
          </span>
          <span style={{ display: "flex", gap: 8 }}>
            <DownloadButton text={output} filename={downloadName} mime={downloadMime} />
            <CopyButton text={output} />
          </span>
        </h2>
        <textarea
          readOnly
          spellCheck={false}
          value={output}
          placeholder="Relabeled output appears here — in the same format you pasted (raw, escaped, or full JSON export)."
        />
      </div>

      <div className="summary">
        <div className="head">
          <span>Changes</span>
          <span>
            <b>{applied}</b> labels
          </span>
        </div>
        <div className="rows">
          {changes.length === 0 ? (
            <div className="empty">Run the tool to see what each element will be named.</div>
          ) : (
            changes.map((c, i) => (
              <div className={`row${c.set ? "" : " kept"}`} key={i}>
                <div className="t">{c.tag}</div>
                <div className="l">
                  {c.set ? (
                    <>
                      {c.oldlabel ? <span className="old">{c.oldlabel}</span> : null}
                      {c.label}
                    </>
                  ) : (
                    <>{(c.oldlabel || c.label) + " (kept)"}</>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
