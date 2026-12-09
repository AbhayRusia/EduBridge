import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  GraduationCap,
  IndianRupee,
  LogIn,
  MapPin,
  Mic,
  Search,
  ShieldCheck,
  Sparkles,
  UserPlus,
  X,
  XCircle,
} from 'lucide-react';
import type {
  MatchResult,
  Scholarship,
  ScholarshipCategory,
  StudentAccountSession,
} from '../types/edubridge';
import heroImage from '../assets/images/hero_scholarship_campus_1796799014740.jpg';
import { SAMPLE_PROFILES } from '../data/sampleProfiles';
import { evaluateScholarship } from '../core/matchingEngine';

interface Page1LandingDirectoryProps {
  scholarships: Scholarship[];
  session: StudentAccountSession | null;
  onNavigateRegister: () => void;
  onNavigateLogin: () => void;
  onDemoQuickLogin: (presetId: string) => Promise<void>;
  onNavigateRecommendations: () => void;
  isBusy: boolean;
}

type QuickFilterKey = 'all' | 'eligible' | 'no-interview' | '50k-plus' | 'state-central';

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

function getProviderMonogram(sch: Scholarship): {
  code: string;
  badgeClass: string;
} {
  const provider = sch.provider.toLowerCase();
  const id = sch.id.toLowerCase();

  if (provider.includes('aicte')) {
    return {
      code: 'AIC',
      badgeClass: 'border-blue-200 bg-blue-50 text-blue-800',
    };
  }
  if (provider.includes('ugc') || provider.includes('university grants')) {
    return {
      code: 'UGC',
      badgeClass: 'border-sky-200 bg-sky-50 text-sky-800',
    };
  }
  if (provider.includes('ministry of education') || id.includes('pm-usp')) {
    return {
      code: 'MOE',
      badgeClass: 'border-indigo-200 bg-indigo-50 text-indigo-800',
    };
  }
  if (provider.includes('social justice')) {
    return {
      code: 'MSJ',
      badgeClass: 'border-blue-200 bg-blue-50 text-blue-900',
    };
  }
  if (provider.includes('persons with disabilities') || provider.includes('depwd')) {
    return {
      code: 'PWD',
      badgeClass: 'border-violet-200 bg-violet-50 text-violet-800',
    };
  }
  if (provider.includes('science and technology') || provider.includes('dst')) {
    return {
      code: 'DST',
      badgeClass: 'border-cyan-200 bg-cyan-50 text-cyan-800',
    };
  }
  if (provider.includes('maharashtra') || id.includes('mahadbt')) {
    return {
      code: 'MAH',
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
    };
  }
  if (provider.includes('reliance')) {
    return {
      code: 'RF',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
    };
  }
  if (provider.includes('foundation for excellence') || id.includes('ffe')) {
    return {
      code: 'FFE',
      badgeClass: 'border-teal-200 bg-teal-50 text-teal-800',
    };
  }
  if (provider.includes('hdfc')) {
    return {
      code: 'HDF',
      badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
    };
  }
  if (provider.includes('sbi') || provider.includes('state bank')) {
    return {
      code: 'SBI',
      badgeClass: 'border-sky-200 bg-sky-50 text-sky-900',
    };
  }

  const words = sch.provider
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !['for', 'and', 'the', 'india', 'govt'].includes(w.toLowerCase()));
  const code =
    words.length >= 2
      ? words
          .slice(0, 3)
          .map((w) => w[0])
          .join('')
          .toUpperCase()
      : sch.provider.slice(0, 3).toUpperCase();

  return {
    code,
    badgeClass: 'border-slate-200 bg-slate-100 text-slate-700',
  };
}

function formatEducationLevelLabel(sch: Scholarship): string {
  const levels = sch.eligibility.allowedEducationLevels;
  if (levels.length >= 4) {
    return 'Class 11–PG / Diploma';
  }
  if (levels.length === 1) {
    return levels[0];
  }
  return levels
    .map((lvl) => {
      if (lvl === 'Undergraduate') return 'UG';
      if (lvl === 'Postgraduate') return 'PG';
      if (lvl === 'High School') return 'Class 11–12';
      return lvl;
    })
    .join(' / ');
}

function formatIncomeCapLabel(sch: Scholarship): string {
  const el = sch.eligibility;
  const hasIncomeCap = el.hasIncomeLimit ?? el.maxIncomeLPA < 90;
  return hasIncomeCap ? `Income ≤₹${el.maxIncomeLPA} LPA` : 'No Income Limit';
}

function formatDomicileLabel(sch: Scholarship): string {
  const states = sch.eligibility.requiredDomicileStates;
  if (!states || states.length === 0) {
    return 'Pan-India';
  }
  if (states.length === 8 && states.includes('Assam')) {
    return 'NER (8 States)';
  }
  return `${states.join(', ')} Domicile`;
}

function formatMeritRuleTag(sch: Scholarship): string | null {
  const el = sch.eligibility;
  if (el.minCgpa) {
    return sch.id === 'reliance-foundation-pg'
      ? `CGPA ≥${el.minCgpa} / GATE`
      : `CGPA ≥${el.minCgpa}`;
  }
  if (el.minScorePercent > 0) {
    return `Min ${el.minScorePercent}% marks`;
  }
  return null;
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

function isStateOrCentralScheme(sch: Scholarship): boolean {
  const tracks = sch.tracks && sch.tracks.length > 0 ? sch.tracks : [sch.category];
  return (
    sch.exclusivityGroup === 'central-govt' ||
    sch.exclusivityGroup === 'state-govt' ||
    tracks.includes('State/Government')
  );
}

function hasNoInterviewProcess(sch: Scholarship): boolean {
  return sch.interviewRounds.length === 0 && !sch.selectionProcess?.hasInterview;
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
  const [quickFilter, setQuickFilter] = useState<QuickFilterKey>('all');
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const matchMap = useMemo(() => {
    const map = new Map<string, MatchResult>();
    if (!session) return map;
    for (const sch of scholarships) {
      map.set(sch.id, evaluateScholarship(session.student.profile, sch));
    }
    return map;
  }, [scholarships, session]);

  const openCount = useMemo(
    () => scholarships.filter((s) => !s.dbStatus || s.dbStatus === 'open').length,
    [scholarships]
  );

  const quickFilterCounts = useMemo(() => {
    return {
      all: scholarships.length,
      eligible: session
        ? scholarships.filter((s) => matchMap.get(s.id)?.eligible).length
        : 0,
      'no-interview': scholarships.filter((s) => hasNoInterviewProcess(s)).length,
      '50k-plus': scholarships.filter((s) => s.awardAmountINR >= 50000).length,
      'state-central': scholarships.filter((s) => isStateOrCentralScheme(s)).length,
    };
  }, [scholarships, session, matchMap]);

  const baseFilteredScholarships = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return scholarships.filter((sch) => {
      const isOpen = !sch.dbStatus || sch.dbStatus === 'open';
      if (statusFilter === 'open' && !isOpen) return false;
      if (statusFilter === 'other' && isOpen) return false;

      if (quickFilter === 'eligible') {
        if (!session || !matchMap.get(sch.id)?.eligible) return false;
      } else if (quickFilter === 'no-interview') {
        if (!hasNoInterviewProcess(sch)) return false;
      } else if (quickFilter === '50k-plus') {
        if (sch.awardAmountINR < 50000) return false;
      } else if (quickFilter === 'state-central') {
        if (!isStateOrCentralScheme(sch)) return false;
      }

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
  }, [scholarships, searchTerm, statusFilter, quickFilter, session, matchMap]);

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

  const hasActiveFilters =
    searchTerm.trim().length > 0 ||
    categoryFilter !== 'All' ||
    statusFilter !== 'all' ||
    quickFilter !== 'all';

  const resetAllFilters = () => {
    setSearchTerm('');
    setCategoryFilter('All');
    setStatusFilter('all');
    setQuickFilter('all');
  };

  return (
    <div className="space-y-12">
      {/* Hero Banner */}
      <section className="overflow-hidden rounded-2xl bg-[#0F2744] text-white shadow-sm">
        <div className="grid items-center gap-8 px-6 py-10 sm:px-10 lg:grid-cols-12 lg:py-12">
          <div className="space-y-6 lg:col-span-7">
            <p className="font-mono text-xs font-medium uppercase tracking-widest text-blue-200">
              Scholarship Preparation &amp; Guidance Portal
            </p>
            <h1 className="text-3xl font-bold leading-tight tracking-tight text-white sm:text-4xl lg:text-[2.65rem]">
              Create one verified student profile. Prepare applications, practice for interviews, and track renewals.
            </h1>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={onNavigateRegister}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-3 text-sm font-semibold text-white transition hover:bg-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F2744]"
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                Register Now
              </button>

              {session ? (
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F2744]"
                >
                  Open My Dashboard
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onNavigateLogin}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/25 bg-white/10 px-5 py-3 text-sm font-semibold text-white transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F2744]"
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
                    className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/5 px-3 py-1.5 text-xs font-medium text-white transition hover:border-blue-300 hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-300 focus-visible:ring-offset-2 focus-visible:ring-offset-[#0F2744] disabled:opacity-50"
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
                  src={heroImage}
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
              Built for Preparation, Not Just Discovery
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              How EduBridge helps you organize documents, draft essays, and prepare before you apply on official portals.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2744]">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              1. Single Profile &amp; Checklist Reuse
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Save Aadhaar, marksheets, category, income, and domicile details once. When preparing for multiple scholarships, EduBridge organizes shared bank details and extra letters before you submit on official sites.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2744]">
              <Mic className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              2. Interview Prep Co-Pilot
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              When you self-report an interview stage on interview-based schemes, your dashboard unlocks a scholarship-specific Video Guide, downloadable PDF brief, and Clarity MCQs grounded in your drafted essays.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F2744]">
              <CalendarClock className="h-4 w-4 text-emerald-600" aria-hidden="true" />
              3. Renewal Checklist &amp; Reminders
            </div>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              Stay organized for Year-2 continuation. After you mark an award as self-reported, EduBridge helps check minimum CGPA, family income thresholds, and renewal dates based on your inputs.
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
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white transition hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
            >
              View My Eligible Matches
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onNavigateRegister}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D4ED8] bg-blue-50 px-4 py-2 text-xs font-semibold text-[#1D4ED8] transition hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
            >
              Check My Eligibility
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        {/* Compact Search & Quick-Filter Chip Bar */}
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-2xs space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative min-w-[240px] flex-1">
              <label htmlFor="directory-search" className="sr-only">
                Search scholarships by name, provider, category, or stream
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="directory-search"
                type="search"
                aria-label="Search scholarships by name, provider, category, or stream"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search by scholarship name, provider, education level, or category..."
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-8 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1"
              />
              {searchTerm.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSearchTerm('')}
                  aria-label="Clear search query"
                  className="absolute right-2 top-2 rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>

            <div
              className="flex items-center gap-1 rounded-lg bg-slate-100 p-1"
              role="group"
              aria-label="Filter by verification status"
            >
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
                  className={`rounded-md px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 ${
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

          {/* Quick-Filter Chip Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <div
              className="flex flex-wrap items-center gap-2"
              role="group"
              aria-label="Quick scholarship filters"
            >
              {(
                [
                  {
                    key: 'all',
                    label: 'All',
                    ariaLabel: `Show all scholarships (${quickFilterCounts.all})`,
                    count: quickFilterCounts.all,
                  },
                  {
                    key: 'eligible',
                    label: 'Eligible for Me',
                    ariaLabel: session
                      ? `Filter to scholarships eligible for your profile (${quickFilterCounts.eligible})`
                      : 'Filter to scholarships eligible for me (requires student login)',
                    count: session ? quickFilterCounts.eligible : null,
                  },
                  {
                    key: 'no-interview',
                    label: 'No Interview',
                    ariaLabel: `Filter to scholarships without an interview (${quickFilterCounts['no-interview']})`,
                    count: quickFilterCounts['no-interview'],
                  },
                  {
                    key: '50k-plus',
                    label: '₹50k+',
                    ariaLabel: `Filter to scholarships offering 50,000 INR or more (${quickFilterCounts['50k-plus']})`,
                    count: quickFilterCounts['50k-plus'],
                  },
                  {
                    key: 'state-central',
                    label: 'State/Central',
                    ariaLabel: `Filter to State and Central Government schemes (${quickFilterCounts['state-central']})`,
                    count: quickFilterCounts['state-central'],
                  },
                ] as const
              ).map((chip) => {
                const isActive = quickFilter === chip.key;
                return (
                  <button
                    key={chip.key}
                    type="button"
                    aria-pressed={isActive}
                    aria-label={chip.ariaLabel}
                    onClick={() => setQuickFilter(chip.key)}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 ${
                      isActive
                        ? 'border-[#0F2744] bg-[#0F2744] text-white shadow-2xs'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:border-slate-300 hover:bg-slate-100 hover:text-[#0F2744]'
                    }`}
                  >
                    {chip.key === 'eligible' && (
                      <ShieldCheck
                        className={`h-3.5 w-3.5 ${isActive ? 'text-emerald-300' : 'text-emerald-600'}`}
                        aria-hidden="true"
                      />
                    )}
                    <span>{chip.label}</span>
                    {chip.count !== null && (
                      <span
                        className={`font-mono text-[11px] tabular-nums ${
                          isActive ? 'text-blue-200' : 'text-slate-500'
                        }`}
                      >
                        {chip.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="tabular-nums">
                Showing <strong className="text-[#0F2744]">{filteredScholarships.length}</strong> of{' '}
                {scholarships.length}
              </span>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="font-semibold text-[#1D4ED8] underline hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] rounded"
                >
                  Reset filters
                </button>
              )}
            </div>
          </div>

          {/* Secondary Track Tabs */}
          <div
            className="flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-2.5"
            role="group"
            aria-label="Filter scholarships by track"
          >
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoryFilter === cat}
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-lg border px-3 py-1 text-xs font-medium transition whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-1 ${
                  categoryFilter === cat
                    ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                {cat} ({categoryCounts[cat]})
              </button>
            ))}
          </div>
        </div>

        {/* Scholarship Cards */}
        {quickFilter === 'eligible' && !session ? (
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-8 text-center space-y-3">
            <p className="text-sm font-semibold text-[#0F2744]">
              Sign in or pick a Demo Quick-Login to filter scholarships eligible for your profile.
            </p>
            <p className="text-xs text-slate-600">
              EduBridge checks your education level, marks, family income, category, and domicile automatically.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onNavigateLogin}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1D4ED8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Student Login
              </button>
              <button
                type="button"
                onClick={onNavigateRegister}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-[#0F2744] transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                Register Now
              </button>
              <button
                type="button"
                onClick={() => setQuickFilter('all')}
                className="inline-flex items-center rounded-lg px-3 py-2 text-xs font-semibold text-[#1D4ED8] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                Show All Schemes
              </button>
            </div>
          </div>
        ) : filteredScholarships.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No scholarships matched your current filter. Clear the search query or switch filter chips.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-xs font-semibold text-[#0F2744] transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
              >
                Reset All Filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid items-stretch gap-5 md:grid-cols-2">
            {filteredScholarships.map((sch) => {
              const isOpen = !sch.dbStatus || sch.dbStatus === 'open';
              const noInterview = hasNoInterviewProcess(sch);
              const safeSources = (sch.officialSources || []).filter((s) => isSafeHttpUrl(s.url));
              const monogram = getProviderMonogram(sch);
              const match = session ? matchMap.get(sch.id) : undefined;
              const meritTag = formatMeritRuleTag(sch);

              return (
                <article
                  key={sch.id}
                  className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 shadow-2xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md"
                >
                  <div className="flex flex-1 flex-col">
                    {/* Standardized Header: Provider Monogram + Status/Match Badges + Aligned Award */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border font-mono text-xs font-bold tracking-tight ${monogram.badgeClass}`}
                          aria-hidden="true"
                          title={sch.provider}
                        >
                          {monogram.code}
                        </div>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold capitalize ${
                                isOpen
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                  : 'border-amber-200 bg-amber-50 text-amber-800'
                              }`}
                            >
                              {sch.dbStatus || 'open'}
                            </span>

                            {match && (
                              <span
                                title={match.explanation}
                                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                                  match.eligible
                                    ? 'border-blue-200 bg-blue-50 text-[#1D4ED8]'
                                    : 'border-slate-200 bg-slate-100 text-slate-600'
                                }`}
                              >
                                {match.eligible ? (
                                  <>
                                    <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                    Eligible · {match.fitScore}% Fit
                                  </>
                                ) : (
                                  <>
                                    <XCircle className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                    Not Eligible
                                  </>
                                )}
                              </span>
                            )}
                          </div>

                          <p className="truncate text-xs font-medium text-slate-500" title={`${sch.category} · ${sch.provider}`}>
                            {sch.category} · {sch.provider}
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right">
                        <div className="font-mono text-base font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                          {sch.awardLabel}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
                          Due {sch.deadlineISO}
                        </div>
                      </div>
                    </div>

                    {/* Standardized Two-Line Title Slot */}
                    <h3
                      title={sch.name}
                      className="mt-3 min-h-[2.75rem] line-clamp-2 text-[15px] font-bold leading-snug text-[#0F2744]"
                    >
                      {sch.name}
                    </h3>

                    {/* Scannable Eligibility Pills / Tags */}
                    <div
                      className="mt-3 mb-4 flex flex-wrap items-center gap-1.5"
                      aria-label="Key eligibility requirements"
                    >
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                        <GraduationCap className="h-3 w-3 text-[#1D4ED8]" aria-hidden="true" />
                        {formatEducationLevelLabel(sch)}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700 tabular-nums">
                        <IndianRupee className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                        {formatIncomeCapLabel(sch)}
                      </span>

                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-700">
                        <MapPin className="h-3 w-3 text-slate-500" aria-hidden="true" />
                        {formatDomicileLabel(sch)}
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-[11px] font-medium ${
                          noInterview
                            ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800'
                            : 'border-amber-200 bg-amber-50/80 text-amber-800'
                        }`}
                      >
                        {noInterview ? (
                          <>
                            <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                            No Interview
                          </>
                        ) : (
                          <>
                            <Mic className="h-3 w-3 text-amber-700" aria-hidden="true" />
                            Interview ({sch.interviewRounds.length} round)
                          </>
                        )}
                      </span>

                      {meritTag && (
                        <span className="inline-flex items-center rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 tabular-nums">
                          {meritTag}
                        </span>
                      )}

                      {sch.eligibility.allowedGenders?.length === 1 &&
                        sch.eligibility.allowedGenders[0] === 'Female' && (
                          <span className="inline-flex items-center rounded-md border border-blue-200 bg-blue-50/60 px-2.5 py-1 text-[11px] font-medium text-blue-800">
                            Female Only
                          </span>
                        )}

                      {sch.eligibility.pwdPriority && (
                        <span className="inline-flex items-center rounded-md border border-violet-200 bg-violet-50/70 px-2.5 py-1 text-[11px] font-medium text-violet-800">
                          PwD ≥40%
                        </span>
                      )}
                    </div>

                    {/* Uniform Two-Column Lifecycle Summary */}
                    <dl className="mt-auto grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-xs text-slate-600">
                      <div className="min-w-0 truncate" title={formatCategoryLabel(sch)}>
                        <dt className="inline font-semibold text-slate-800">Categories: </dt>
                        <dd className="inline">{formatCategoryLabel(sch)}</dd>
                      </div>
                      <div
                        className="min-w-0 truncate tabular-nums"
                        title={
                          sch.renewalPolicy.renewable
                            ? `Renewable yearly (Min ${sch.renewalPolicy.minRenewalCGPA} CGPA)`
                            : 'One-time / term grant'
                        }
                      >
                        <dt className="inline font-semibold text-slate-800">Renewal: </dt>
                        <dd className="inline">
                          {sch.renewalPolicy.renewable
                            ? `Yearly (≥${sch.renewalPolicy.minRenewalCGPA} CGPA)`
                            : 'One-time / term'}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Standardized Action Footer */}
                  <div className="mt-3.5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3.5 text-xs">
                    <div className="flex flex-wrap items-center gap-3">
                      {safeSources.map((src) => (
                        <a
                          key={src.url}
                          href={src.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded font-medium text-[#1D4ED8] underline hover:text-blue-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]"
                        >
                          <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          {src.organization}
                        </a>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={session ? onNavigateRecommendations : onNavigateRegister}
                      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-2 text-xs font-semibold shadow-2xs transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2 ${
                        session
                          ? 'bg-[#1D4ED8] text-white hover:bg-blue-800'
                          : 'bg-[#0F2744] text-white hover:bg-[#1D4ED8]'
                      }`}
                    >
                      {session ? 'Check Fit in Matches' : 'Prepare Application'}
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
