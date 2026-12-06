import React from "react";
import type { Debrief } from "../api/types";
import { Card } from "./common/Card";
import { relativeTime } from "../utils/time";

/**
 * DebriefBlock — the agent's four-part close-out note.
 *
 * Rendered at the top of a delivered dossier. Four labeled sections;
 * empty fields render as "—" so the structure is always legible. Day-4
 * will restyle this into a hero case-file header — keep it plain here.
 */

export interface DebriefBlockProps {
  debrief: Debrief;
}

function Field({ label, value }: { label: string; value?: string | null }) {
  const has = value != null && value.trim().length > 0;
  return (
    <div>
      <div className="text-xs font-mono uppercase tracking-wide text-ink-faint">
        {label}
      </div>
      <p
        className={
          has
            ? "mt-1 font-serif text-ink leading-relaxed whitespace-pre-wrap"
            : "mt-1 font-serif text-ink-faint"
        }
      >
        {has ? value : "—"}
      </p>
    </div>
  );
}

export function DebriefBlock({ debrief }: DebriefBlockProps) {
  // Render nothing if the entire debrief is effectively empty. The page
  // uses "(debrief if populated)" — an object with all-null fields is
  // technically present but not useful.
  const anyField =
    !!debrief.what_i_did ||
    !!debrief.what_i_found ||
    !!debrief.what_you_should_do_next ||
    !!debrief.what_i_couldnt_figure_out;
  if (!anyField) return null;

  return (
    <Card className="border-l-4 border-l-accent">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="text-xs font-mono uppercase tracking-wide text-ink-muted">
          Debrief
        </div>
        {debrief.drafted_at ? (
          <span className="text-xs font-mono text-ink-faint">
            drafted {relativeTime(debrief.drafted_at)}
          </span>
        ) : null}
      </div>

      <div className="space-y-5">
        <Field label="What I did" value={debrief.what_i_did} />
        <Field label="What I found" value={debrief.what_i_found} />
        <Field
          label="What you should do next"
          value={debrief.what_you_should_do_next}
        />
        <Field
          label="What I couldn't figure out"
          value={debrief.what_i_couldnt_figure_out}
        />
      </div>
    </Card>
  );
}

export default DebriefBlock;
