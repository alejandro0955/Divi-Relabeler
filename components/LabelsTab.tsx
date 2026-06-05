"use client";

import { CopyButton, DownloadButton } from "./common";
import type { LabelChange } from "@/lib/types";

export function LabelsTab({
  output,
  changes,
  onRelabel,
  outputFormatLabel,
  hasInput,
  downloadName,
  downloadMime,
}: {
  output: string;
  changes: LabelChange[];
  onRelabel: () => void;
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
          Generates compact <b style={{ color: "var(--text)", margin: "0 4px" }}>Role + Element type</b> labels
          (e.g. “Welcome Section”, “Pricing Row”, “Get Started Button”).
        </span>
        <div className="spacer" />
        <button className="btn-go" onClick={onRelabel} disabled={!hasInput}>
          Relabel ↓
        </button>
      </div>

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
