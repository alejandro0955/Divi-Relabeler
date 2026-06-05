"use client";

import { useState } from "react";
import type { AssessmentRating } from "@/lib/types";

export function Switch({
  checked,
  onChange,
  label,
  title,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  title?: string;
}) {
  return (
    <label className="ctl" title={title}>
      <span className="switch">
        <input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="slider" />
      </span>
      {label}
    </label>
  );
}

export function CopyButton({
  text,
  label = "Copy",
  className = "btn-ghost copy",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  async function copy() {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* ignore */
      }
      document.body.removeChild(ta);
    }
    setDone(true);
    setTimeout(() => setDone(false), 1200);
  }
  return (
    <button type="button" className={className} onClick={copy} disabled={!text}>
      {done ? "Copied ✓" : label}
    </button>
  );
}

export function DownloadButton({
  text,
  filename,
  mime = "application/json",
  label = "Download",
  className = "btn-ghost",
}: {
  text: string;
  filename: string;
  mime?: string;
  label?: string;
  className?: string;
}) {
  function download() {
    if (!text) return;
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <button type="button" className={className} onClick={download} disabled={!text}>
      {label}
    </button>
  );
}

export function RatingDot({ rating }: { rating: AssessmentRating }) {
  return <span className={`bdot ${rating}`} aria-label={rating} />;
}
