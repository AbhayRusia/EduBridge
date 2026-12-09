import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CheckSquare,
  Clock,
  ExternalLink,
  Landmark,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import type { BatchSelectionResult, MatchResult } from '../types/edubridge';

interface Stage2MatchingProps {
  batchResult: BatchSelectionResult | null;
  selectedIds: string[];
  onToggleSelect: (scholarshipId: string) => void;
  onSelectAllEligible: (eligibleIds: string[]) => void;
  onResetToAgentRecommendation: () => void;
  onProceedToGaps: () => void;
}

type TrackFilter = 'all' | 'private' | 'gov' | 'other';

export const Stage2Matching: React.FC<Stage2MatchingProps> = ({
  batchResult,
  selectedIds,
  onToggleSelect,
  onSelectAllEligible,
  onResetToAgentRecommendation,
  onProceedToGaps,
}) => {
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');

  if (!batchResult) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm text-slate-300">
        Complete Stage 1 onboarding to run the Autonomous Matching &amp; Batch Selection Agent.
      </div>
    );
  }

  const eligibleMatches = batchResult.matches.filter((m) => m.eligible);
  const ineligibleMatches = batchResult.matches.filter((m) => !m.eligible);

  const privateEligible = eligibleMatches.filter(
    (m) => m.scholarship.category === 'Private/Corporate'
  );
  const govEligible = eligibleMatches.filter(
    (m) =>
      m.scholarship.category === 'State/Government' ||
      m.scholarship.exclusivityGroup === 'central-govt'
  );
  const otherEligible = eligibleMatches.filter(
    (m) =>
      m.scholarship.category !== 'Private/Corporate' &&
      m.scholarship.category !== 'State/Government' &&
      m.scholarship.exclusivityGroup !== 'central-govt'
  );

  const filteredEligible =
    trackFilter === 'private'
      ? privateEligible
      : trackFilter === 'gov'
        ? govEligible
        : trackFilter === 'other'
          ? otherEligible
          : eligibleMatches;

  const selectedMatches = batchResult.matches.filter((m) =>
    selectedIds.includes(m.scholarship.id)
  );
  const selectedTotalINR = selectedMatches.reduce(
    (sum, m) => sum + m.scholarship.awardAmountINR,
    0
  );

  // Check if user manually selected conflicting central-govt / state-govt scholarships
  const groupCounts = new Map<string, number>();
  for (const m of selectedMatches) {
    if (m.scholarship.exclusivityGroup !== 'independent') {
      groupCounts.set(
        m.scholarship.exclusivityGroup,
        (groupCounts.get(m.scholarship.exclusivityGroup) || 0) + 1
      );
    }
  }
  const hasGroupConflict = Array.from(groupCounts.values()).some((c) => c > 1);

  const renderCard = (item: MatchResult) => {
    const isSelected = selectedIds.includes(item.scholarship.id);
    const isPrivate = item.scholarship.category === 'Private/Corporate';
    const isGov =
      item.scholarship.category === 'State/Government' ||
      item.scholarship.exclusivityGroup === 'central-govt';

    return (
      <article
        key={item.scholarship.id}
        className={`rounded-2xl border p-4 transition ${
          isSelected
            ? 'border-indigo-500/70 bg-indigo-950/25 shadow-md shadow-indigo-950/40'
            : item.eligible
              ? 'border-slate-800 bg-slate-900/70 hover:border-slate-700'
              : 'border-slate-800/70 bg-slate-950/60 opacity-75'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            {item.eligible && (
              <input
                type="checkbox"
                id={`select-${item.scholarship.id}`}
                checked={isSelected}
                onChange={() => onToggleSelect(item.scholarship.id)}
                aria-label={`Select ${item.scholarship.name}`}
                className="mt-1 h-4 w-4 cursor-pointer rounded border-slate-600 text-indigo-500"
              />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor={item.eligible ? `select-${item.scholarship.id}` : undefined}
                  className="cursor-pointer text-base font-semibold text-white"
                >
                  {item.scholarship.name}
                </label>
                {item.recommendedByAgent && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Agent Pick
                  </span>
                )}
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                    isPrivate
                      ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                      : isGov
                        ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                        : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  {isPrivate ? (
                    <Building2 className="h-3 w-3" aria-hidden="true" />
                  ) : isGov ? (
                    <Landmark className="h-3 w-3" aria-hidden="true" />
                  ) : null}
                  {item.scholarship.category}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                {item.scholarship.provider} · Deadline: {item.scholarship.deadlineISO} (
                {item.scholarship.daysLeft}d left)
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="text-base font-bold text-emerald-300">
              {item.scholarship.awardLabel}
            </div>
            <div className="text-xs text-slate-400">
              Fit:{' '}
              <span className="font-semibold text-indigo-300">{item.fitScore}%</span> · Odds:{' '}
              <span className="font-semibold text-sky-300">{item.probabilityScore}%</span>
            </div>
          </div>
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-slate-300">{item.explanation}</p>
        {item.recommendationReason && (
          <p className="mt-1.5 rounded-lg border border-indigo-500/25 bg-indigo-950/40 px-2.5 py-1.5 text-xs text-indigo-200">
            <strong>Autonomous Rationale:</strong> {item.recommendationReason}
          </p>
        )}
        {item.conflictWarning && !isSelected && (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {item.conflictWarning}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {item.criteriaBreakdown.map((c) => (
            <span
              key={c.criterion}
              title={c.detail}
              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] ${
                c.status === 'pass'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : c.status === 'partial'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {c.status === 'pass' ? (
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              ) : c.status === 'partial' ? (
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              ) : (
                <XCircle className="h-3 w-3" aria-hidden="true" />
              )}
              {c.criterion}: {c.detail}
            </span>
          ))}
        </div>

        {item.humanReviewNotes && item.humanReviewNotes.length > 0 && (
          <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-950/30 px-2.5 py-1.5 text-[11px] text-amber-200">
            <strong>Manual Guideline Checks:</strong> {item.humanReviewNotes.join(' · ')}
          </div>
        )}

        {item.scholarship.officialSources && item.scholarship.officialSources.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-400">
            <div className="flex flex-wrap items-center gap-3">
              {item.scholarship.officialSources.map((src) => (
                <a
                  key={`${src.organization}-${src.url}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 underline"
                >
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  {src.organization} (checked {src.checkedDate})
                </a>
              ))}
            </div>
            {item.verificationPrompt && <span>{item.verificationPrompt}</span>}
          </div>
        )}
      </article>
    );
  };

  return (
    <div className="space-y-5">
      {/* Autonomous Strategy Banner */}
      <section className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
              <TrendingUp className="h-3.5 w-3.5" aria-hidden="true" />
              Stage 2 · Autonomous Batch Optimization
            </span>
            <h2 className="mt-2 text-xl font-bold text-white">
              Found {eligibleMatches.length} Eligible Scholarships ({privateEligible.length} Private · {govEligible.length} Govt/State · {otherEligible.length} Need/Special)
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              {batchResult.agentStrategySummary}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/30 px-4 py-2.5">
              <div className="text-[11px] uppercase tracking-wider text-emerald-300">
                Selected Upside
              </div>
              <div className="text-lg font-bold text-white">
                ₹{selectedTotalINR.toLocaleString('en-IN')}
              </div>
            </div>
            <div className="rounded-xl border border-sky-500/30 bg-sky-950/30 px-4 py-2.5">
              <div className="text-[11px] uppercase tracking-wider text-sky-300">
                Time Saved
              </div>
              <div className="inline-flex items-center gap-1 text-lg font-bold text-white">
                <Clock className="h-4 w-4 text-sky-300" aria-hidden="true" />
                ~{batchResult.estimatedManualMinutesSaved}m
              </div>
            </div>
          </div>
        </div>

        {batchResult.excludedCounts &&
          (batchResult.excludedCounts.unverified > 0 || batchResult.excludedCounts.closed > 0) && (
            <div className="mt-3 rounded-xl border border-slate-700/80 bg-slate-950/60 px-3 py-2 text-xs text-slate-300">
              <strong>SQLite Verification Gate:</strong> Excluded{' '}
              {batchResult.excludedCounts.unverified} unverified and{' '}
              {batchResult.excludedCounts.closed} closed scholarship(s) from confident
              recommendations. Use <em>Official SQL Catalog</em> in the header to review or verify
              their active cycle dates.
            </div>
          )}

        {hasGroupConflict && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/40 px-3 py-2 text-xs text-amber-200"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <span>
              Notice: Your manual override selected multiple scholarships from the same government exclusivity group. You may still proceed, or reset to the conflict-free Agent Pick.
            </span>
          </div>
        )}
      </section>

      {/* Eligible List with Track Filters & Select All */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter eligible scholarships by track">
            {(
              [
                ['all', `All Eligible (${eligibleMatches.length})`],
                ['private', `Private & Corporate (${privateEligible.length})`],
                ['gov', `Government & State (${govEligible.length})`],
                ['other', `Need & Specialized (${otherEligible.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={trackFilter === key}
                onClick={() => setTrackFilter(key)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                  trackFilter === key
                    ? 'border-indigo-400 bg-indigo-600 text-white'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={eligibleMatches.length === 0}
              onClick={() =>
                onSelectAllEligible(eligibleMatches.map((m) => m.scholarship.id))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-40"
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Select All Eligible ({eligibleMatches.length})
            </button>
            <button
              type="button"
              onClick={onResetToAgentRecommendation}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs font-medium text-slate-300 hover:border-indigo-400 hover:text-white"
            >
              Restore Agent Optimal Batch ({batchResult.recommendedIds.length})
            </button>
          </div>
        </div>

        <div className="space-y-3">{filteredEligible.map(renderCard)}</div>
      </section>

      {/* Ineligible List (Transparent Reasoning) */}
      {ineligibleMatches.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-slate-400">
            Filtered Out by Constraints ({ineligibleMatches.length})
          </h3>
          <div className="space-y-3">{ineligibleMatches.map(renderCard)}</div>
        </section>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <div className="text-xs text-slate-300">
          <strong>{selectedIds.length}</strong> scholarship(s) queued for Stage 3 Gap Analysis.
        </div>
        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={onProceedToGaps}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
        >
          Collect Missing Scholarship-Specific Items
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
