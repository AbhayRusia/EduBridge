import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Sparkles,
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
  onBackToOnboarding: () => void;
}

type TrackFilter = 'all' | 'private' | 'gov' | 'other';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const Stage2Matching: React.FC<Stage2MatchingProps> = ({
  batchResult,
  selectedIds,
  onToggleSelect,
  onSelectAllEligible,
  onResetToAgentRecommendation,
  onProceedToGaps,
  onBackToOnboarding,
}) => {
  const [trackFilter, setTrackFilter] = useState<TrackFilter>('all');
  const [showIneligible, setShowIneligible] = useState(false);

  if (!batchResult) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <p className="text-sm text-slate-600">
          Complete your student profile in Onboarding or use Demo Quick-Login to generate personalized eligible scholarship recommendations.
        </p>
        <button
          type="button"
          onClick={onBackToOnboarding}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          Go to Student Onboarding
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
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
    const safeSources = (item.scholarship.officialSources || []).filter((s) =>
      isSafeHttpUrl(s.url)
    );

    return (
      <article
        key={item.scholarship.id}
        className={`rounded-xl border p-5 transition ${
          isSelected
            ? 'border-[#1D4ED8] bg-blue-50/40'
            : item.eligible
              ? 'border-slate-200 bg-white hover:border-slate-300'
              : 'border-slate-200 bg-slate-50 opacity-80'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {item.eligible && (
              <input
                type="checkbox"
                id={`select-${item.scholarship.id}`}
                checked={isSelected}
                onChange={() => onToggleSelect(item.scholarship.id)}
                aria-label={`Select ${item.scholarship.name}`}
                className="mt-1 h-4 w-4 cursor-pointer rounded border-slate-300 text-[#1D4ED8]"
              />
            )}
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor={item.eligible ? `select-${item.scholarship.id}` : undefined}
                  className="cursor-pointer text-base font-bold text-[#0F2744]"
                >
                  {item.scholarship.name}
                </label>
                {item.recommendedByAgent && (
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Recommended Fit
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-600">
                {item.scholarship.category} · {item.scholarship.provider} · Deadline:{' '}
                <span className="font-mono tabular-nums">{item.scholarship.deadlineISO}</span> (
                <span className="tabular-nums">{item.scholarship.daysLeft}d</span> left)
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="font-mono text-base font-bold text-emerald-700 tabular-nums">
              {item.scholarship.awardLabel}
            </div>
            <div className="text-xs text-slate-600 tabular-nums">
              Fit: <strong className="text-[#1D4ED8]">{item.fitScore}%</strong> · Selection Odds:{' '}
              <strong>{item.probabilityScore}%</strong>
            </div>
          </div>
        </div>

        <p className="mt-3 text-sm leading-relaxed text-slate-700">{item.explanation}</p>

        {item.recommendationReason && (
          <div className="mt-2.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-[#0F2744]">
            <strong>Why It Matches:</strong> {item.recommendationReason}
          </div>
        )}

        {item.conflictWarning && !isSelected && (
          <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-800">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {item.conflictWarning}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-100 pt-2.5 text-xs">
          {item.criteriaBreakdown.map((c) => (
            <span
              key={c.criterion}
              className={`inline-flex items-center gap-1 ${
                c.status === 'pass'
                  ? 'text-emerald-700'
                  : c.status === 'partial'
                    ? 'text-amber-700'
                    : 'text-rose-700'
              }`}
            >
              {c.status === 'pass' ? (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : c.status === 'partial' ? (
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <XCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              <span>
                <strong>{c.criterion}:</strong> {c.detail}
              </span>
            </span>
          ))}
        </div>

        {safeSources.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-500">
            <div className="flex flex-wrap items-center gap-3">
              {safeSources.map((src) => (
                <a
                  key={`${src.organization}-${src.url}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] underline hover:text-blue-900"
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
    <div className="space-y-6">
      {/* AI Agent Recommendation Summary Banner */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-5">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              Page 3 · Eligible Scholarship Recommendations
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F2744]">
              {eligibleMatches.length} Eligible Scholarships Found for Your Profile
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
              {batchResult.agentStrategySummary}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4 border-l border-slate-200 pl-5">
            <div>
              <div className="text-xs font-medium text-slate-500">Selected Grant Potential</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-700 tabular-nums">
                ₹{selectedTotalINR.toLocaleString('en-IN')}
              </div>
            </div>
            <div>
              <div className="text-xs font-medium text-slate-500">Manual Effort Saved</div>
              <div className="mt-1 font-mono text-xl font-bold text-[#0F2744] tabular-nums">
                ~{batchResult.estimatedManualMinutesSaved} min
              </div>
            </div>
          </div>
        </div>

        {batchResult.excludedCounts &&
          (batchResult.excludedCounts.unverified > 0 || batchResult.excludedCounts.closed > 0) && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
              <strong>SQLite Verification Gate:</strong> Excluded{' '}
              <span className="tabular-nums">{batchResult.excludedCounts.unverified}</span> unverified and{' '}
              <span className="tabular-nums">{batchResult.excludedCounts.closed}</span> closed catalog entries from recommendations until official cycle dates are verified.
            </div>
          )}

        {hasGroupConflict && (
          <div
            role="alert"
            className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              Your selection includes multiple schemes from the same government exclusivity group. You can still prepare both or restore the conflict-free shortlist.
            </span>
          </div>
        )}
      </section>

      {/* Filter & Multi-Select Controls */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter eligible scholarships by track"
          >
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
                className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                  trackFilter === key
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={eligibleMatches.length === 0}
              onClick={() =>
                onSelectAllEligible(eligibleMatches.map((m) => m.scholarship.id))
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-40"
            >
              <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
              Select All Eligible ({eligibleMatches.length})
            </button>
            <button
              type="button"
              onClick={onResetToAgentRecommendation}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Restore Recommended Shortlist ({batchResult.recommendedIds.length})
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {filteredEligible.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
              No eligible scholarships in this track filter. Try switching to All Eligible.
            </div>
          ) : (
            filteredEligible.map(renderCard)
          )}
        </div>
      </section>

      {/* Collapsible Secondary View for Ineligible Transparency */}
      {ineligibleMatches.length > 0 && (
        <section className="rounded-xl border border-slate-200 bg-white p-4">
          <button
            type="button"
            onClick={() => setShowIneligible((v) => !v)}
            className="flex w-full items-center justify-between text-left text-xs font-semibold text-slate-600 hover:text-[#0F2744]"
          >
            <span>
              Why {ineligibleMatches.length} other open scheme(s) were filtered out (eligibility constraints)
            </span>
            {showIneligible ? (
              <ChevronUp className="h-4 w-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          {showIneligible && <div className="mt-4 space-y-3">{ineligibleMatches.map(renderCard)}</div>}
        </section>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div className="text-sm text-slate-700">
          <strong className="tabular-nums">{selectedIds.length}</strong> scholarship(s) shortlisted for preparation.
        </div>
        <button
          type="button"
          disabled={selectedIds.length === 0}
          onClick={onProceedToGaps}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
        >
          Collect Missing Details &amp; Checklists
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
