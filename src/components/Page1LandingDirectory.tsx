import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  LogIn,
  Mic,
  Search,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import type { Scholarship, ScholarshipCategory, StudentAccountSession } from '../types/edubridge';
import { SAMPLE_PROFILES } from '../data/sampleProfiles';

interface Page1LandingDirectoryProps {
  scholarships: Scholarship[];
  session: StudentAccountSession | null;
  onNavigateRegister: () => void;
  onNavigateLogin: () => void;
  onDemoQuickLogin: (presetId: string) => Promise<void>;
  onNavigateRecommendations: () => void;
  isBusy: boolean;
}

const CATEGORIES: Array<ScholarshipCategory | 'All'> = [
  'All',
  'Merit-Based',
  'Need-Based',
  'State/Government',
  'Private/Corporate',
  'Specialized Grant',
];

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function formatEligibilitySummary(sch: Scholarship): string {
  const el = sch.eligibility;
  const parts: string[] = [];

  if (el.allowedEducationLevels.length >= 4) {
    parts.push('Class 11 to PG / Diploma');
  } else {
    parts.push(el.allowedEducationLevels.join(', '));
  }

  if (el.allowedStudyYears?.length) {
    parts.push(el.allowedStudyYears.join(' / '));
  }

  if (el.courseFieldLabel) {
    parts.push(el.courseFieldLabel);
  } else if (el.preferredBranches?.length) {
    parts.push(el.preferredBranches.slice(0, 3).join(', '));
  }

  if (el.allowedGenders?.length === 1 && el.allowedGenders[0] === 'Female') {
    parts.push('Female students only');
  }

  if (el.minCgpa) {
    parts.push(
      sch.id === 'reliance-foundation-pg'
        ? `CGPA ≥${el.minCgpa} or GATE 550–1000`
        : `CGPA ≥${el.minCgpa}`
    );
  } else if (el.minScorePercent > 0) {
    parts.push(`Min ${el.minScorePercent}% marks`);
  }

  const hasIncomeCap = el.hasIncomeLimit ?? el.maxIncomeLPA < 90;
  if (hasIncomeCap) {
    parts.push(`Family income ≤₹${el.maxIncomeLPA} LPA`);
  } else {
    parts.push('No income limit');
  }

  if (el.pwdPriority && !el.qualitativeCriteria?.some((q) => q.includes('PwD'))) {
    parts.push('PwD ≥40% benchmark disability');
  }

  if (el.qualitativeCriteria?.length) {
    for (const note of el.qualitativeCriteria) {
      if (!parts.includes(note)) {
        parts.push(note);
      }
    }
  }

  return parts.join(' · ');
}

function formatCategoryLabel(sch: Scholarship): string {
  if (sch.eligibility.allowedCategories.length >= 5) {
    return 'All categories';
  }
  if (sch.id === 'nsp-post-matric-obc-ebc-dnt') {
    return 'OBC, EBC, DNT';
  }
  if (sch.id === 'mahadbt-rajarshi-shahu-ebc') {
    return 'General, EWS, SEBC';
  }
  return sch.eligibility.allowedCategories.join(', ');
}

function formatDomicileLabel(sch: Scholarship): string {
  const states = sch.eligibility.requiredDomicileStates;
  if (!states || states.length === 0) {
    return 'Pan-India';
  }
  if (states.length === 8 && states.includes('Assam')) {
    return 'North Eastern Region (8 states)';
  }
  return `${states.join(', ')} domicile`;
}

export const Page1LandingDirectory: React.FC<Page1LandingDirectoryProps> = ({
  scholarships,
  session,
  onNavigateRegister,
  onNavigateLogin,
  onDemoQuickLogin,
  onNavigateRecommendations,
  isBusy,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ScholarshipCategory | 'All'>('All');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'other'>('all');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const openCount = useMemo(
    () => scholarships.filter((s) => !s.dbStatus || s.dbStatus === 'open').length,
    [scholarships]
  );

  const baseFilteredScholarships = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scholarships.filter((sch) => {
      const isOpen = !sch.dbStatus || sch.dbStatus === 'open';
      if (statusFilter === 'open' && !isOpen) return false;
      if (statusFilter === 'other' && isOpen) return false;
      if (!q) return true;
      return (
        sch.name.toLowerCase().includes(q) ||
        sch.provider.toLowerCase().includes(q) ||
        sch.summary.toLowerCase().includes(q) ||
        (sch.tracks || [sch.category]).some((t) => t.toLowerCase().includes(q)) ||
        (sch.eligibility.courseFieldLabel?.toLowerCase().includes(q) ?? false) ||
        (sch.eligibility.qualitativeCriteria?.some((c) => c.toLowerCase().includes(q)) ?? false) ||
        sch.eligibility.allowedEducationLevels.some((lvl) => lvl.toLowerCase().includes(q)) ||
        sch.eligibility.allowedCategories.some((cat) => cat.toLowerCase().includes(q))
      );
    });
  }, [scholarships, searchTerm, statusFilter]);

  const categoryCounts = useMemo(() => {
    const counts: Record<ScholarshipCategory | 'All', number> = {
      All: baseFilteredScholarships.length,
      'Merit-Based': 0,
      'Need-Based': 0,
      'State/Government': 0,
      'Private/Corporate': 0,
      'Specialized Grant': 0,
    };
    for (const sch of baseFilteredScholarships) {
      const tracks = sch.tracks && sch.tracks.length > 0 ? sch.tracks : [sch.category];
      for (const track of tracks) {
        counts[track] = (counts[track] || 0) + 1;
      }
    }
    return counts;
  }, [baseFilteredScholarships]);

  const filteredScholarships = useMemo(() => {
    if (categoryFilter === 'All') return baseFilteredScholarships;
    return baseFilteredScholarships.filter((sch) => {
      const tracks = sch.tracks && sch.tracks.length > 0 ? sch.tracks : [sch.category];
      return tracks.includes(categoryFilter);
    });
  }, [baseFilteredScholarships, categoryFilter]);

  return (
    <div className="space-y-12">
      {/* Hero Banner */}
      <section className="overflow-hidden rounded-2xl bg-[#0F2744] text-white shadow-sm">
        <div className="grid items-center gap-8 px-6 py-10 sm:px-10 lg:grid-cols-12 lg:py-12">
          <div className="space-y-6 lg:col-span-7">
            <p className="font-mono text-xs font-medium uppercase tracking-widest text-blue-200">
              Autonomous Scholarship Lifecycle Portal
            </p>
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.65rem]">
              Create one verified student profile. Let EduBridge apply, coach, and renew for you.
            </h1>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onNavigateRegister}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-600"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Register Now
              </button>

              {session ? (
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  Open My Dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  Student Login
                </button>
              )}
            </div>

            {/* Evaluator Quick-Test Helper */}
            <div className="border-t border-white/15 pt-4">
              <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-300">
                <span className="font-semibold text-blue-200">Demo Quick-Login:</span>
                {SAMPLE_PROFILES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onDemoQuickLogin(preset.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:border-blue-300 hover:bg-white/15 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                    {preset.profile.fullName} ({preset.profile.category})
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-xl border border-white/15 bg-[#163559]">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_scholarship_campus_1796799014740.jpg"
                  alt="Indian university students collaborating on scholarship applications on campus"
                  onError={() => setHeroImgFailed(true)}
                  className="aspect-video w-full object-cover"
                />
              ) : (
                <div className="flex aspect-video w-full items-center justify-center bg-[#163559] p-6 text-center text-sm text-blue-100">
                  EduBridge Verified Scholarship Workspace
                </div>
              )}
              <div className="grid grid-cols-3 divide-x divide-white/15 border-t border-white/15 bg-[#0C2038] px-4 py-3 text-center">
                <div>
                  <div className="font-mono text-lg font-bold text-white tabular-nums">
                    {scholarships.length}
                  </div>
                  <div className="text-[11px] text-slate-300">Catalog Schemes</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-bold text-emerald-300 tabular-nums">
                    {openCount}
                  </div>
                  <div className="text-[11px] text-slate-300">Verified Open</div>
                </div>
                <div>
                  <div className="font-mono text-lg font-bold text-blue-200 tabular-nums">
                    1x
                  </div>
                  <div className="text-[11px] text-slate-300">Profile Vault</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Why EduBridge Differs from Passive Directories */}
      <section aria-labelledby="edubridge-advantage-heading" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="edubridge-advantage-heading"
              className="text-2xl font-bold tracking-tight text-[#0F2744]"
            >
              Built for Execution, Not Just Discovery
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              How EduBridge automates the scholarship journey beyond traditional listing boards.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2744]">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              1. Single Onboarding &amp; Gap Deduplication
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Upload Aadhaar, marksheets, category, income, and domicile once. When applying to 3+ scholarships, EduBridge collects shared DBT bank details and extra letters only once.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2744]">
              <Mic className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              2. Multi-Round Interview Co-Pilot
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              When shortlisted for interviews, your dashboard unlocks a scholarship-specific Video Guide, downloadable PDF brief, and Clarity MCQs grounded in your submitted essays.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2744]">
              <CalendarClock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              3. Proactive Next-Year Renewal Agent
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Never lose Year-2 funding. EduBridge monitors minimum CGPA, family income thresholds, and renewal dates, alerting you ahead of continuation deadlines.
            </p>
          </div>
        </div>
      </section>

      {/* Searchable & Filterable Scholarship Directory */}
      <section aria-labelledby="directory-heading" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 id="directory-heading" className="text-2xl font-bold tracking-tight text-[#0F2744]">
              Verified Scholarship Directory
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Browse live schemes stored in SQLite across Central Government, State DBT, Corporate CSR, and Specialized STEM tracks.
            </p>
          </div>

          {session ? (
            <button
              type="button"
              onClick={onNavigateRecommendations}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              View My Eligible Matches
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onNavigateRegister}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D4ED8] bg-blue-50 px-4 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
            >
              Check My Eligibility
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Filter Controls */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                aria-label="Search scholarships by name, provider, category, or stream"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by scholarship name, provider, education level, or category..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1" role="group" aria-label="Filter by verification status">
              {(
                [
                  ['all', `All (${scholarships.length})`],
                  ['open', `Open (${openCount})`],
                  ['other', `Upcoming / Unverified (${scholarships.length - openCount})`],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={statusFilter === key}
                  onClick={() => setStatusFilter(key)}
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    statusFilter === key
                      ? 'bg-white text-[#0F2744] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filter scholarships by track"
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg border px-3 py-1 text-xs font-medium transition whitespace-nowrap ${
                  categoryFilter === cat
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300'
                }`}
              >
                {cat} ({categoryCounts[cat]})
              </button>
            ))}
          </div>
        </div>

        {/* Scholarship Cards */}
        {filteredScholarships.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-600">
            No scholarships matched your current filter. Clear the search query or switch category tabs.
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredScholarships.map((sch) => {
              const isOpen = !sch.dbStatus || sch.dbStatus === 'open';
              const hasInterview = sch.interviewRounds.length > 0;
              const safeSources = (sch.officialSources || []).filter((s) => isSafeHttpUrl(s.url));

              return (
                <article
                  key={sch.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition hover:border-slate-300"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                              isOpen
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-amber-200 bg-amber-50 text-amber-800'
                            }`}
                          >
                            {sch.dbStatus || 'open'}
                          </span>
                          <span className="text-xs font-medium text-slate-500">
                            {sch.category} · {sch.provider}
                          </span>
                        </div>
                        <h3 className="mt-1.5 text-base font-bold text-[#0F2744]">{sch.name}</h3>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                          {sch.awardLabel}
                        </div>
                        <div className="font-mono text-xs text-slate-500 tabular-nums">
                          Due {sch.deadlineISO}
                        </div>
                      </div>
                    </div>

                    {/* Clean unboxed eligibility & lifecycle metadata */}
                    <dl className="grid gap-x-4 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:grid-cols-2">
                      <div className="sm:col-span-2 leading-relaxed">
                        <dt className="inline font-semibold text-slate-800">Eligibility: </dt>
                        <dd className="inline tabular-nums">
                          {formatEligibilitySummary(sch)}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold text-slate-800">Categories: </dt>
                        <dd className="inline">{formatCategoryLabel(sch)}</dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold text-slate-800">Domicile: </dt>
                        <dd className="inline">{formatDomicileLabel(sch)}</dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold text-slate-800">Interview: </dt>
                        <dd className="inline">
                          {hasInterview
                            ? `${sch.interviewRounds.length} round(s) (${sch.interviewRounds[0].format})`
                            : 'Direct verification (no interview)'}
                        </dd>
                      </div>
                      <div>
                        <dt className="inline font-semibold text-slate-800">Renewal: </dt>
                        <dd className="inline tabular-nums">
                          {sch.renewalPolicy.renewable
                            ? `Renewable yearly (Min ${sch.renewalPolicy.minRenewalCGPA} CGPA)`
                            : 'One-time / term grant'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      {safeSources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-[#1D4ED8] underline hover:text-blue-900"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          {src.organization}
                        </a>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={session ? onNavigateRecommendations : onNavigateRegister}
                      className="inline-flex items-center gap-1 font-semibold text-[#0F2744] hover:text-[#1D4ED8]"
                    >
                      {session ? 'Check Fit in Matches' : 'Apply via EduBridge'}
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
