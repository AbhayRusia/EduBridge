import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import type { StudentProfile } from '../types/edubridge';
import type {
  DbRecommendationItem,
  DbRecommendationResponse,
  DbScholarshipRecord,
  DbScholarshipStatus,
  StudentQueryCriteria,
} from '../types/scholarshipDb';
import {
  fetchDbScholarships,
  queryDbRecommendations,
  refreshDbScholarship,
} from '../lib/apiClient';
import { getNormalizedPercentage } from '../core/sanitizer';

interface OfficialCatalogPanelProps {
  profile: StudentProfile;
  onCatalogUpdated?: () => void;
}

const STATUS_BADGE: Record<DbScholarshipStatus, string> = {
  open: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300',
  upcoming: 'border-sky-500/40 bg-sky-500/15 text-sky-300',
  closed: 'border-slate-600 bg-slate-800 text-slate-300',
  unverified: 'border-amber-500/40 bg-amber-500/15 text-amber-300',
};

export const OfficialCatalogPanel: React.FC<OfficialCatalogPanelProps> = ({
  profile,
  onCatalogUpdated,
}) => {
  const [records, setRecords] = useState<DbScholarshipRecord[]>([]);
  const [statusFilter, setStatusFilter] = useState<DbScholarshipStatus | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [recResult, setRecResult] = useState<DbRecommendationResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Inline refresh modal state for verifying dates/status on official portals
  const [refreshTarget, setRefreshTarget] = useState<DbScholarshipRecord | null>(null);
  const [refreshStatus, setRefreshStatus] = useState<DbScholarshipStatus>('open');
  const [refreshStart, setRefreshStart] = useState('2026-12-01');
  const [refreshDeadline, setRefreshDeadline] = useState('2027-01-31');
  const [refreshNotes, setRefreshNotes] = useState('');

  const loadCatalogAndMatch = async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const list = await fetchDbScholarships({
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: searchQuery.trim() || undefined,
      });
      setRecords(list);

      const criteria: StudentQueryCriteria = {
        educationLevel: profile.educationLevel,
        courseField: profile.branchStream,
        studyYear: profile.currentYearOrSem.includes('1') ? '1st Year' : profile.currentYearOrSem,
        marksPercent: getNormalizedPercentage(profile),
        cgpa: profile.scoreType === 'CGPA' ? profile.scoreValue : undefined,
        annualFamilyIncomeINR: Math.round(profile.annualFamilyIncomeLPA * 100000),
        domicileState: profile.domicileState,
        category: profile.category,
        gender: profile.gender,
        pwdStatus: profile.pwdStatus,
      };
      const recs = await queryDbRecommendations(criteria, true);
      setRecResult(recs);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to reach SQLite catalog API.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadCatalogAndMatch();
  }, [statusFilter]);

  const handleOpenRefresh = (rec: DbScholarshipRecord) => {
    setRefreshTarget(rec);
    setRefreshStatus(rec.scholarship.status === 'unverified' ? 'open' : rec.scholarship.status);
    setRefreshStart(rec.scholarship.applicationStartDate || '2026-12-01');
    setRefreshDeadline(rec.scholarship.applicationDeadlineDate || '2027-01-31');
    setRefreshNotes(rec.scholarship.verificationNotes || '');
  };

  const handleSubmitRefresh = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!refreshTarget) return;
    setErrorMsg(null);
    try {
      await refreshDbScholarship(refreshTarget.scholarship.id, {
        status: refreshStatus,
        applicationStartDate: refreshStart || null,
        applicationDeadlineDate: refreshDeadline || null,
        nextRefreshDueDate: '2027-03-01',
        verificationNotes: refreshNotes,
      });
      setRefreshTarget(null);
      await loadCatalogAndMatch();
      onCatalogUpdated?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Verification update failed.');
    }
  };

  const renderRecommendationCard = (item: DbRecommendationItem) => {
    const s = item.sourceRecord.scholarship;
    const da = item.derivedAssessment;
    return (
      <article
        key={s.id}
        className="rounded-xl border border-emerald-500/35 bg-emerald-950/15 p-4 space-y-2.5"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold text-white">{s.name}</h4>
              <span
                className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_BADGE[s.status]}`}
              >
                {s.status}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              {s.provider} · Deadline: {s.applicationDeadlineDate || 'Unconfirmed'}
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs font-semibold text-emerald-300">
              Derived Fit: {da.derivedFitScore}%
            </div>
            <div className="text-[11px] text-slate-400">{s.awardDetailsNote || 'See guidelines'}</div>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {da.criteriaEvaluated.map((c) => (
            <span
              key={c.ruleId}
              className={`rounded-md border px-2 py-0.5 text-[11px] ${
                c.outcome === 'pass'
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : c.outcome === 'manual_review'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                    : 'border-rose-500/30 bg-rose-500/10 text-rose-300'
              }`}
            >
              {c.ruleType}: {c.detail}
            </span>
          ))}
        </div>

        {da.humanReviewNotes.length > 0 && (
          <div className="rounded-lg border border-amber-500/30 bg-amber-950/30 p-2 text-xs text-amber-200">
            <strong>Manual Checks Required:</strong> {da.humanReviewNotes.join(' | ')}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2 text-[11px] text-slate-300">
          <div className="flex flex-wrap items-center gap-3">
            {da.officialSources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 underline"
              >
                <ExternalLink className="h-3 w-3" />
                {src.organization} (checked {src.checkedDate})
              </a>
            ))}
          </div>
          <span className="text-slate-400">{da.verificationPrompt}</span>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-indigo-500/40 bg-slate-900/90 p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
              <Database className="h-3.5 w-3.5" />
              SQLite Official Scholarship Database (PostgreSQL-Portable)
            </span>
            <h2 className="mt-2 text-xl font-bold text-white">
              Official-Source Catalog &amp; Verification Gate
            </h2>
            <p className="mt-1 text-xs text-slate-300 max-w-3xl">
              Built strictly from official government portals (scholarships.gov.in, AICTE, DST,
              UGC, MahaDBT) and provider websites—never Buddy4Study. Records marked{' '}
              <span className="text-amber-300 font-semibold">unverified</span> or{' '}
              <span className="text-slate-300 font-semibold">closed</span> are automatically
              excluded from confident recommendations until reviewed.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalogAndMatch()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-600/20 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-600/30"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Query SQL DB with {profile.fullName}
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {recResult && (
          <div className="grid gap-3 sm:grid-cols-3 text-xs">
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/20 p-3">
              <div className="text-emerald-300 font-semibold flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" /> Confident Verified Matches
              </div>
              <div className="mt-1 text-lg font-bold text-white">
                {recResult.recommendations.length}
              </div>
            </div>
            <div className="rounded-xl border border-amber-500/30 bg-amber-950/20 p-3">
              <div className="text-amber-300 font-semibold flex items-center gap-1">
                <ShieldAlert className="h-3.5 w-3.5" /> Excluded (Unverified / Closed)
              </div>
              <div className="mt-1 text-lg font-bold text-white">
                {recResult.excludedCounts.unverified + recResult.excludedCounts.closed}
              </div>
              <div className="text-[11px] text-slate-400">
                {recResult.excludedCounts.unverified} unverified · {recResult.excludedCounts.closed}{' '}
                closed
              </div>
            </div>
            <div className="rounded-xl border border-slate-700 bg-slate-950/60 p-3">
              <div className="text-slate-300 font-semibold">Total Records in SQLite</div>
              <div className="mt-1 text-lg font-bold text-white">{records.length}</div>
              <div className="text-[11px] text-slate-400">4 normalized tables</div>
            </div>
          </div>
        )}
      </section>

      {recResult && recResult.recommendations.length > 0 && (
        <section className="space-y-3">
          <h3 className="text-sm font-semibold uppercase tracking-wider text-emerald-300">
            Confident Verified Recommendations for {profile.fullName}
          </h3>
          <div className="space-y-3">
            {recResult.recommendations.map(renderRecommendationCard)}
          </div>
        </section>
      )}

      {/* Filterable Full Catalog */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {(['all', 'open', 'upcoming', 'unverified', 'closed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-lg border px-2.5 py-1 text-xs font-semibold capitalize ${
                  statusFilter === st
                    ? 'border-indigo-400 bg-indigo-600 text-white'
                    : 'border-slate-700 bg-slate-950 text-slate-300 hover:border-slate-500'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadCatalogAndMatch();
                }}
                placeholder="Search official catalog..."
                className="rounded-lg border border-slate-700 bg-slate-950 pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadCatalogAndMatch()}
              className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              Filter
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {records.map((rec) => {
            const { scholarship: s, rules, sources, requiredDocuments } = rec;
            const officialSrc = sources.find((src) => src.isOfficialSource);
            return (
              <article
                key={s.id}
                className="rounded-xl border border-slate-800 bg-slate-950/70 p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-sm font-semibold text-white">{s.name}</h4>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${STATUS_BADGE[s.status]}`}
                      >
                        {s.status}
                      </span>
                      <span className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-300">
                        {s.scopeRegion}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {s.provider} · Start: {s.applicationStartDate || 'Unverified'} · Deadline:{' '}
                      {s.applicationDeadlineDate || 'Unverified'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenRefresh(rec)}
                    className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-semibold text-indigo-200 hover:bg-indigo-500/20"
                  >
                    <CheckCircle2 className="h-3 w-3" />
                    Verify / Refresh Status
                  </button>
                </div>

                <p className="text-xs text-slate-300">{s.shortSummary}</p>
                {s.awardDetailsNote && (
                  <p className="text-xs text-emerald-300/90">
                    <strong>Award:</strong> {s.awardDetailsNote}
                  </p>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {rules.map((r) => (
                    <span
                      key={r.id}
                      className={`rounded-md border px-2 py-0.5 text-[11px] ${
                        r.requiresHumanReview
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                          : 'border-slate-700 bg-slate-900 text-slate-300'
                      }`}
                    >
                      {r.ruleType} ({r.operator}): {r.valueText || r.notes}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-slate-400">
                  <div className="flex flex-wrap items-center gap-3">
                    {officialSrc && (
                      <a
                        href={officialSrc.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-indigo-300 hover:text-indigo-200 underline"
                      >
                        <ExternalLink className="h-3 w-3" />
                        Official Source: {officialSrc.sourceOrganization} (checked{' '}
                        {officialSrc.checkedDate})
                      </a>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3 w-3" />
                      {requiredDocuments.length} required doc(s)
                    </span>
                  </div>
                  {s.verificationNotes && (
                    <span className="inline-flex items-center gap-1 text-amber-300/90">
                      <AlertTriangle className="h-3 w-3 shrink-0" />
                      {s.verificationNotes}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {refreshTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Verify and refresh scholarship status"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitRefresh}
            className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 p-5 space-y-4 shadow-2xl"
          >
            <h3 className="text-base font-bold text-white">
              Refresh Official Verification — {refreshTarget.scholarship.name}
            </h3>
            <p className="text-xs text-slate-400">
              Confirm active cycle dates on{' '}
              <span className="text-indigo-300">{refreshTarget.scholarship.applicationUrl}</span>{' '}
              before marking as open.
            </p>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs text-slate-300">
                Status
                <select
                  value={refreshStatus}
                  onChange={(e) => setRefreshStatus(e.target.value as DbScholarshipStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                >
                  <option value="open">open</option>
                  <option value="upcoming">upcoming</option>
                  <option value="closed">closed</option>
                  <option value="unverified">unverified</option>
                </select>
              </label>
              <label className="block text-xs text-slate-300">
                Start Date (ISO)
                <input
                  type="date"
                  value={refreshStart}
                  onChange={(e) => setRefreshStart(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </label>
              <label className="block text-xs text-slate-300">
                Deadline (ISO)
                <input
                  type="date"
                  value={refreshDeadline}
                  onChange={(e) => setRefreshDeadline(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
                />
              </label>
            </div>
            <label className="block text-xs text-slate-300">
              Verification Notes
              <textarea
                rows={2}
                value={refreshNotes}
                onChange={(e) => setRefreshNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs text-white"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRefreshTarget(null)}
                className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-indigo-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-indigo-500"
              >
                Save Verification Update
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
