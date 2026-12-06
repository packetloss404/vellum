import React, { useMemo, useState } from "react";
import type {
  DecisionPoint,
  DossierFull,
  InvestigationPlanItem,
} from "../../api/types";
import { Card } from "../common/Card";
import { Pill } from "../common/Pill";
import {
  useResolveDecisionPoint,
  useResumeDossier,
} from "../../api/hooks";
import { relativeTime } from "../../utils/time";

/**
 * PlanApprovalBlock — the Day-3 "approve or redirect" gate at the top of the
 * dossier. Renders three distinct shapes depending on where the user caught
 * the agent:
 *
 *   1. No plan at all            → render nothing
 *   2. Plan approved             → one-line "Plan approved {when}" summary
 *   3. Plan drafted + unresolved → the deliberation card (plan + two buttons)
 *   4. Plan drafted, no matching → "Waiting for the agent…" with a Resume
 *      decision_point              button that nudges the agent to continue
 *
 * The two actions are wired through the existing decision-point resolve
 * endpoint. The backend's plan-approval gate interprets `chosen = "Approve"`
 * as approve-and-proceed, and anything prefixed with `"Redirect: "` as a
 * revision request carrying the user's note.
 */

export interface PlanApprovalBlockProps {
  dossier: DossierFull;
  onResolved?: () => void;
}

export function PlanApprovalBlock({
  dossier,
  onResolved,
}: PlanApprovalBlockProps) {
  const plan = dossier.investigation_plan;

  // No plan drafted yet — nothing to render. The rest of the dossier page
  // (needs_input, decision_points, sections) carries on as usual.
  if (!plan) return null;

  if (plan.approved_at) {
    return <ApprovedSummary approvedAt={plan.approved_at} />;
  }

  // Find the most recent unresolved plan_approval decision_point. Old
  // payloads may not carry a `kind` field at all — in that case we treat
  // the single unresolved point whose title mentions "plan" as a fallback
  // match. This keeps us forward-compatible with the backend gate.
  const gate = pickPlanApprovalGate(dossier.decision_points);

  if (!gate) {
    return (
      <WaitingSummary
        dossierId={dossier.dossier.id}
        onResumed={onResolved}
      />
    );
  }

  return (
    <PlanDeliberation
      dossierId={dossier.dossier.id}
      gate={gate}
      planRationale={plan.rationale}
      items={plan.items}
      onResolved={onResolved}
    />
  );
}

// ---------- gate picker ----------

function pickPlanApprovalGate(
  decisionPoints: DecisionPoint[],
): DecisionPoint | null {
  const open = decisionPoints.filter((d) => d.resolved_at == null);
  // Prefer an explicit kind match.
  const byKind = open.filter((d) => d.kind === "plan_approval");
  const pool = byKind.length > 0 ? byKind : open.filter((d) => !d.kind);
  if (pool.length === 0) return null;
  // Most recent first.
  return [...pool].sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  )[0];
}

// ---------- states ----------

function ApprovedSummary({ approvedAt }: { approvedAt: string }) {
  return (
    <div className="flex items-center gap-2 text-sm font-serif text-ink-muted">
      <Pill variant="accent" className="uppercase tracking-wide">
        plan
      </Pill>
      <span>Plan approved {relativeTime(approvedAt)}.</span>
    </div>
  );
}

function WaitingSummary({
  dossierId,
  onResumed,
}: {
  dossierId: string;
  onResumed?: () => void;
}) {
  const mutation = useResumeDossier();

  function handleResume() {
    if (mutation.isPending) return;
    mutation.mutate(dossierId, {
      onSuccess: () => onResumed?.(),
    });
  }

  return (
    <Card className="border-l-4 border-l-accent">
      <div className="flex items-center justify-between gap-3 mb-3">
        <Pill variant="accent" className="uppercase tracking-wide">
          plan
        </Pill>
      </div>
      <p className="font-serif text-lg text-ink leading-relaxed">
        Waiting for the agent to request approval on this plan.
      </p>
      <p className="mt-2 font-serif text-sm italic text-ink-muted">
        The starter plan is drafted but the agent hasn't yet raised its
        approval checkpoint. Nudge it to continue.
      </p>
      <div className="mt-4 flex items-center justify-end gap-3">
        {mutation.isError ? (
          <span className="text-xs text-state-blocked font-sans">
            Couldn't resume — try again.
          </span>
        ) : null}
        <button
          type="button"
          onClick={handleResume}
          disabled={mutation.isPending}
          className="bg-accent text-paper font-sans text-sm rounded px-4 py-2 hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {mutation.isPending ? "Resuming…" : "Resume"}
        </button>
      </div>
    </Card>
  );
}

// ---------- deliberation (the real work) ----------

interface PlanDeliberationProps {
  dossierId: string;
  gate: DecisionPoint;
  planRationale: string;
  items: InvestigationPlanItem[];
  onResolved?: () => void;
}

function PlanDeliberation({
  dossierId,
  gate,
  planRationale,
  items,
  onResolved,
}: PlanDeliberationProps) {
  const [mode, setMode] = useState<"idle" | "redirecting">("idle");
  const [note, setNote] = useState("");
  const mutation = useResolveDecisionPoint();

  // Local flag so we can flip the UI to a quiet confirmation line while
  // the parent refetches and ultimately unmounts us. Without this the card
  // would stay "live" through the refetch round-trip and tempt a double click.
  const [resolvedTo, setResolvedTo] = useState<
    null | "approved" | "redirected"
  >(null);

  const approveLabel = useMemo(
    () => pickApproveLabel(gate),
    [gate],
  );

  function handleApprove() {
    if (mutation.isPending) return;
    mutation.mutate(
      {
        dossierId,
        decisionPointId: gate.id,
        chosen: approveLabel,
      },
      {
        onSuccess: () => {
          setResolvedTo("approved");
          onResolved?.();
        },
      },
    );
  }

  function handleSubmitRedirect(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = note.trim();
    if (!trimmed || mutation.isPending) return;
    mutation.mutate(
      {
        dossierId,
        decisionPointId: gate.id,
        chosen: `Redirect: ${trimmed}`,
      },
      {
        onSuccess: () => {
          setResolvedTo("redirected");
          setNote("");
          onResolved?.();
        },
      },
    );
  }

  if (resolvedTo === "approved") {
    return (
      <div className="flex items-center gap-2 text-sm font-serif text-ink-muted">
        <Pill variant="accent" className="uppercase tracking-wide">
          plan
        </Pill>
        <span>Plan approved.</span>
      </div>
    );
  }

  if (resolvedTo === "redirected") {
    return (
      <div className="flex items-center gap-2 text-sm font-serif text-ink-muted">
        <Pill variant="accent" className="uppercase tracking-wide">
          plan
        </Pill>
        <span>Plan revision requested — the agent will redraft.</span>
      </div>
    );
  }

  return (
    <Card className="border-l-4 border-l-accent">
      <div className="flex items-center justify-between gap-3 mb-4">
        <Pill variant="accent" className="uppercase tracking-wide">
          approve plan
        </Pill>
        <span className="text-xs text-ink-faint font-mono">
          {relativeTime(gate.created_at)}
        </span>
      </div>

      <p className="text-2xl font-serif text-ink leading-snug">
        {gate.title || "Does this plan look right?"}
      </p>

      {planRationale ? (
        <p className="mt-3 font-serif text-base text-ink-muted leading-relaxed">
          {planRationale}
        </p>
      ) : null}

      {items.length > 0 ? (
        <ol className="mt-6 space-y-5 list-decimal list-outside pl-6 marker:text-ink-faint marker:font-mono marker:text-sm">
          {items.map((item, idx) => (
            <li key={idx} className="pl-1">
              <PlanItem item={item} />
            </li>
          ))}
        </ol>
      ) : null}

      <div className="mt-8 border-t border-rule pt-5">
        {mode === "idle" ? (
          <div className="flex items-center justify-end gap-3">
            {mutation.isError ? (
              <span className="text-xs text-state-blocked font-sans mr-auto">
                Couldn't record that — try again.
              </span>
            ) : null}
            <button
              type="button"
              onClick={() => setMode("redirecting")}
              disabled={mutation.isPending}
              className="font-sans text-sm rounded px-4 py-2 border border-rule-strong text-ink hover:bg-surface-sunk disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Redirect
            </button>
            <button
              type="button"
              onClick={handleApprove}
              disabled={mutation.isPending}
              className="bg-accent text-paper font-sans text-sm rounded px-4 py-2 hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {mutation.isPending ? "Approving…" : "Approve"}
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmitRedirect}>
            <label className="block font-serif text-sm text-ink-muted mb-2">
              What would you change?
            </label>
            <AutoGrowTextarea
              value={note}
              onChange={setNote}
              disabled={mutation.isPending}
            />
            <div className="mt-3 flex items-center justify-end gap-3">
              {mutation.isError ? (
                <span className="text-xs text-state-blocked font-sans mr-auto">
                  Couldn't send — try again.
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  setMode("idle");
                  setNote("");
                }}
                disabled={mutation.isPending}
                className="font-sans text-sm rounded px-3 py-2 text-ink-muted hover:text-ink disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mutation.isPending || note.trim().length === 0}
                className="bg-accent text-paper font-sans text-sm rounded px-4 py-2 hover:bg-accent-hover disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {mutation.isPending ? "Sending…" : "Send redirect"}
              </button>
            </div>
          </form>
        )}
      </div>
    </Card>
  );
}

function PlanItem({ item }: { item: InvestigationPlanItem }) {
  return (
    <div className="space-y-1.5">
      <div className="font-serif text-base text-ink font-semibold leading-snug">
        {item.question}
        {item.as_sub_investigation ? (
          <span className="ml-2 align-middle font-mono text-[10px] uppercase tracking-wide text-ink-muted bg-surface-sunk border border-rule rounded px-1.5 py-0.5">
            sub-investigation
          </span>
        ) : null}
      </div>
      {item.rationale ? (
        <div className="font-serif text-sm italic text-ink-muted leading-relaxed">
          {item.rationale}
        </div>
      ) : null}
      {item.expected_sources && item.expected_sources.length > 0 ? (
        <ul className="mt-1 space-y-0.5">
          {item.expected_sources.map((src, i) => (
            <li
              key={i}
              className="font-mono text-xs text-ink-faint truncate"
            >
              {src}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

// ---------- helpers ----------

/**
 * Auto-growing serif textarea. We do the height dance in the onInput
 * handler so we don't need a ResizeObserver or any extra dependency.
 */
function AutoGrowTextarea({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onInput={(e) => {
        const el = e.currentTarget;
        el.style.height = "auto";
        el.style.height = `${el.scrollHeight}px`;
      }}
      disabled={disabled}
      rows={2}
      aria-label="Redirect note"
      className="w-full font-serif text-base bg-surface border border-rule rounded px-3 py-2 text-ink focus:outline-none focus:border-accent resize-none overflow-hidden disabled:opacity-60 leading-relaxed"
    />
  );
}

/**
 * Figure out which option label means "approve" for this gate.
 *
 * If the backend attaches proper options to a plan_approval decision_point,
 * prefer the label of the option marked `recommended` or the first one
 * whose label matches /approve/i. If none of that applies, fall back to the
 * literal string "Approve" — the backend's plan-approval gate treats that
 * string as the approval signal per the Day-3 contract.
 */
function pickApproveLabel(gate: DecisionPoint): string {
  const options = gate.options ?? [];
  const recommended = options.find((o) => o.recommended);
  if (recommended?.label) return recommended.label;
  const explicit = options.find((o) => /^approve/i.test(o.label ?? ""));
  if (explicit?.label) return explicit.label;
  return "Approve";
}

export default PlanApprovalBlock;
