import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  ExternalLink,
  FileText,
  RefreshCw,
  Search,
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

const STATUS_STYLE: Record<DbScholarshipStatus, string> = {
  open: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  upcoming: 'border-blue-300 bg-blue-50 text-blue-800',
  closed: 'border-slate-300 bg-slate-100 text-slate-700',
  unverified: 'border-amber-300 bg-amber-50 text-amber-800',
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

  const [refreshTarget, setRefreshTarget] = useState<DbScholarshipRecord | null>(null);
  const [adminKey, setAdminKey] = useState('');
  const [refreshError, setRefreshError] = useState<string | null>(null);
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
    setRefreshError(null);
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
    setRefreshError(null);
    try {
      await refreshDbScholarship(refreshTarget.scholarship.id, adminKey, {
        status: refreshStatus,
        applicationStartDate: refreshStart || null,
        applicationDeadlineDate: refreshDeadline || null,
        nextRefreshDueDate: '2027-03-01',
        verificationNotes: refreshNotes,
      });
      setRefreshTarget(null);
      setAdminKey('');
      setRefreshError(null);
      await loadCatalogAndMatch();
      onCatalogUpdated?.();
    } catch (err) {
      setRefreshError(err instanceof Error ? err.message : 'Verification update failed.');
    }
  };

  const renderRecommendationCard = (item: DbRecommendationItem) => {
    const s = item.sourceRecord.scholarship;
    const da = item.derivedAssessment;
    return (
      <article
        key={s.id}
        className="space-y-2.5 rounded-xl border border-emerald-200 bg-white p-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-sm font-semibold text-slate-900">{s.name}</h4>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLE[s.status]}`}
              >
                {s.status}
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              {s.provider} · Deadline: <span className="font-mono">{s.applicationDeadlineDate || 'Unconfirmed'}</span>
            </p>
          </div>
          <div className="text-right">
            <div className="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
              Fit Score: {da.derivedFitScore}%
            </div>
            <div className="text-xs text-slate-600">{s.awardDetailsNote || 'See guidelines'}</div>
          </div>
        </div>

        <p className="text-xs text-slate-600">
          {da.criteriaEvaluated.map((c) => `${c.ruleType}: ${c.detail}`).join(' · ')}
        </p>

        {da.humanReviewNotes.length > 0 && (
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <strong>Manual Checks Required:</strong> {da.humanReviewNotes.join(' · ')}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-3">
            {da.officialSources.map((src) => (
              <a
                key={src.url}
                href={src.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium text-blue-700 underline hover:text-blue-900"
              >
                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                {src.organization} (checked {src.checkedDate})
              </a>
            ))}
          </div>
          <span className="text-slate-500">{da.verificationPrompt}</span>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-blue-800">
              <Database className="h-4 w-4" aria-hidden="true" />
              Official Scholarship Database · SQLite (PostgreSQL-Portable)
            </div>
            <h1 className="mt-1.5 text-2xl font-bold text-[#0F2744]">
              Official-Source Catalog &amp; Verification Gate
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-slate-600">
              Built strictly from official government portals (scholarships.gov.in, AICTE, DST, UGC, MahaDBT) and provider websites. Records marked unverified or closed are excluded from confident recommendations until verified.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadCatalogAndMatch()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white hover:bg-[#173761] whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
            Refresh SQL Query
          </button>
        </div>

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800">
            {errorMsg}
          </div>
        )}

        {recResult && (
          <div className="grid gap-4 sm:grid-cols-3 border-t border-slate-100 pt-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-600">Verified Open Matches</div>
              <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {recResult.recommendations.length}
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-600">Excluded (Unverified / Closed)</div>
              <div className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
                {recResult.excludedCounts.unverified + recResult.excludedCounts.closed}
              </div>
              <div className="text-xs text-slate-500">
                {recResult.excludedCounts.unverified} unverified · {recResult.excludedCounts.closed} closed
              </div>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
              <div className="text-xs font-medium text-slate-600">Total Records in SQLite</div>
              <div className="mt-1 font-mono text-2xl font-bold text-[#0F2744] tabular-nums">
                {records.length}
              </div>
            </div>
          </div>
        )}
      </section>

      {recResult && recResult.recommendations.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-semibold text-[#0F2744]">
            Verified Recommendations for {profile.fullName || 'Current Profile'}
          </h2>
          <div className="space-y-3">{recResult.recommendations.map(renderRecommendationCard)}</div>
        </section>
      )}

      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(['all', 'open', 'upcoming', 'unverified', 'closed'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') void loadCatalogAndMatch();
                }}
                placeholder="Search official catalog..."
                className="rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400"
              />
            </div>
            <button
              type="button"
              onClick={() => void loadCatalogAndMatch()}
              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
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
                className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-semibold text-slate-900">{s.name}</h3>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize ${STATUS_STYLE[s.status]}`}
                      >
                        {s.status}
                      </span>
                      <span className="text-xs text-slate-500">{s.scopeRegion}</span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-600">
                      {s.provider} · Start: {s.applicationStartDate || 'Unverified'} · Deadline:{' '}
                      {s.applicationDeadlineDate || 'Unverified'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleOpenRefresh(rec)}
                    className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Verify / Refresh
                  </button>
                </div>

                <p className="text-xs leading-relaxed text-slate-700">{s.shortSummary}</p>
                {s.awardDetailsNote && (
                  <p className="text-xs font-medium text-emerald-800">
                    Award: {s.awardDetailsNote}
                  </p>
                )}

                <p className="text-xs text-slate-600">
                  Rules: {rules.map((r) => `${r.ruleType}: ${r.valueText || r.notes}`).join(' · ')}
                </p>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-xs text-slate-600">
                  <div className="flex flex-wrap items-center gap-3">
                    {officialSrc && (
                      <a
                        href={officialSrc.sourceUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-blue-700 underline hover:text-blue-900"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        {officialSrc.sourceOrganization} (checked {officialSrc.checkedDate})
                      </a>
                    )}
                    <span className="inline-flex items-center gap-1">
                      <FileText className="h-3 w-3" aria-hidden="true" />
                      {requiredDocuments.length} required doc(s)
                    </span>
                  </div>
                  {s.verificationNotes && (
                    <span className="inline-flex items-center gap-1 text-amber-800">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
        >
          <form
            onSubmit={handleSubmitRefresh}
            className="w-full max-w-lg space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-xl"
          >
            <h3 className="text-base font-bold text-slate-900">
              Refresh Official Verification — {refreshTarget.scholarship.name}
            </h3>
            <p className="text-xs text-slate-600">
              Confirm active cycle dates on{' '}
              <span className="font-mono text-blue-700">{refreshTarget.scholarship.applicationUrl}</span>{' '}
              before marking as open.
            </p>
            {refreshError && (
              <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800">
                {refreshError}
              </p>
            )}
            <label className="block text-xs font-medium text-slate-700">
              Catalog admin key
              <input
                type="password"
                autoComplete="off"
                value={adminKey}
                onChange={(e) => setAdminKey(e.target.value)}
                required
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="block text-xs font-medium text-slate-700">
                Status
                <select
                  value={refreshStatus}
                  onChange={(e) => setRefreshStatus(e.target.value as DbScholarshipStatus)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                >
                  <option value="open">open</option>
                  <option value="upcoming">upcoming</option>
                  <option value="closed">closed</option>
                  <option value="unverified">unverified</option>
                </select>
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Start Date (ISO)
                <input
                  type="date"
                  value={refreshStart}
                  onChange={(e) => setRefreshStart(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>
              <label className="block text-xs font-medium text-slate-700">
                Deadline (ISO)
                <input
                  type="date"
                  value={refreshDeadline}
                  onChange={(e) => setRefreshDeadline(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                />
              </label>
            </div>
            <label className="block text-xs font-medium text-slate-700">
              Verification Notes
              <textarea
                rows={2}
                value={refreshNotes}
                onChange={(e) => setRefreshNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRefreshTarget(null);
                  setAdminKey('');
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0F2744] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#173761]"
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
