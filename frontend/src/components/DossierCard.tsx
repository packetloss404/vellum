import React from "react";
import { Link } from "react-router-dom";
import { Card } from "./common/Card";
import { Pill } from "./common/Pill";
import { relativeTime } from "../utils/time";
import type { Dossier, DossierFull, DossierStatus } from "../api/types";

/**
 * DossierCard — one row in the dossier index.
 *
 * Shows title, truncated problem statement, type/status pill row, and a
 * terse counts line (sections / sub-investigations / artifacts / last
 * visited). This is a day-3 scaffold; day 4 will polish the typography
 * and the counts row into evidence-of-work footnotes. The counts come
 * from an optional `summary` prop — the list endpoint may or may not
 * hand them over in v1, and the row is fine without them.
 */

const TRUNCATE_LIMIT = 180;

function truncate(s: string, n: number): string {
  if (!s) return "";
  if (s.length <= n) return s;
  const sliced = s.slice(0, n);
  const lastSpace = sliced.lastIndexOf(" ");
  const clean = (lastSpace > 40 ? sliced.slice(0, lastSpace) : sliced).trimEnd();
  return clean + "…";
}

function statusPillVariant(
  status: string,
): "default" | "accent" | "attention" {
  return (status as DossierStatus) === "active" ? "accent" : "default";
}

export interface DossierCardSummary {
  sections?: number;
  sub_investigations?: number;
  artifacts?: number;
}

export interface DossierCardProps {
  dossier: Dossier;
  summary?: DossierCardSummary;
}

/**
 * Helper: the list endpoint returns `Dossier` (no counts). Day-4 will
 * likely swap to a richer row. For now, callers who happen to already
 * have a DossierFull can hand counts through via `summary`.
 */
export function summaryFromFull(full: DossierFull): DossierCardSummary {
  return {
    sections: full.sections?.length ?? 0,
    sub_investigations: full.sub_investigations?.length ?? 0,
    artifacts: full.artifacts?.length ?? 0,
  };
}

export function DossierCard({ dossier, summary }: DossierCardProps) {
  const preview = truncate(dossier.problem_statement ?? "", TRUNCATE_LIMIT);
  const typeLabel = dossier.dossier_type.replace(/_/g, " ");
  const lastVisited = dossier.last_visited_at
    ? relativeTime(dossier.last_visited_at)
    : null;
  const updated = relativeTime(dossier.updated_at);

  const counts: string[] = [];
  if (summary) {
    if (typeof summary.sections === "number") {
      counts.push(`${summary.sections} sections`);
    }
    if (typeof summary.sub_investigations === "number") {
      counts.push(`${summary.sub_investigations} sub-investigations`);
    }
    if (typeof summary.artifacts === "number") {
      counts.push(`${summary.artifacts} artifacts`);
    }
  }

  return (
    <Link
      to={`/dossiers/${dossier.id}`}
      className="block group focus:outline-none focus-visible:ring-2 focus-visible:ring-accent rounded"
    >
      <Card className="transition-colors group-hover:border-rule-strong">
        <div className="text-xl font-serif text-ink group-hover:text-accent transition-colors">
          {dossier.title}
        </div>
        {preview ? (
          <p className="text-sm font-serif text-ink-muted mt-2 leading-relaxed">
            {preview}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-ink-faint mt-4">
          <span className="lowercase tracking-wide">{typeLabel}</span>
          <span aria-hidden="true">·</span>
          <Pill variant={statusPillVariant(dossier.status)}>
            {dossier.status}
          </Pill>
          <span aria-hidden="true">·</span>
          <span>
            {lastVisited ? `visited ${lastVisited}` : `updated ${updated}`}
          </span>
        </div>

        {counts.length > 0 ? (
          <div className="mt-2 text-xs font-mono text-ink-faint">
            {counts.join(" · ")}
          </div>
        ) : null}
      </Card>
    </Link>
  );
}

export default DossierCard;
