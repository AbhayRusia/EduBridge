import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  BellRing,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FastForward,
  FileText,
  HelpCircle,
  Info,
  Lock,
  LogIn,
  PlayCircle,
  Printer,
  RefreshCw,
  Send,
  Sparkles,
  Upload,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type {
  CollectedGapData,
  DashboardApplicationStatus,
  InterviewPrepPackage,
  RenewalRecord,
  Scholarship,
  StudentAccountSession,
  StudentApplicationRecord,
  StudentProfile,
} from '../types/edubridge';
import { SAMPLE_PROFILES } from '../data/sampleProfiles';
import { fetchInterviewPrepPackage } from '../lib/apiClient';
import {
  getNextStageOption,
  getScholarshipProcessConfig,
  isInProgressStatus,
} from '../core/applicationProcess';
import { buildInterviewNotesPdfBlob } from '../core/pdfGenerator';
import { getRenewalNotificationBanner } from '../core/renewalEngine';
import { VideoGuidePlayer } from './VideoGuidePlayer';

interface Page5StudentDashboardProps {
  session: StudentAccountSession | null;
  profile: StudentProfile;
  gapData: CollectedGapData;
  scholarships: Scholarship[];
  applications: StudentApplicationRecord[];
  onLoginStudent: (email: string, password: string) => Promise<void>;
  onDemoQuickLogin: (presetId: string) => Promise<void>;
  onNavigateRegister: () => void;
  onNavigateRecommendations: () => void;
  onUpdateApplicationStatus: (
    applicationId: string,
    nextStatus: DashboardApplicationStatus
  ) => Promise<void>;
  onArmRenewal: (applicationId: string) => Promise<void>;
  onDisarmRenewal: (applicationId: string) => Promise<void>;
  onAdvanceRenewalTimeline: (applicationId: string) => Promise<void>;
  onUpdateRenewalFields: (
    applicationId: string,
    patch: Partial<
      Pick<RenewalRecord, 'latestCGPA' | 'backlogsCount' | 'updatedIncomeLPA' | 'promotedToYear'>
    >
  ) => Promise<void>;
  onToggleRenewalDoc: (
    applicationId: string,
    docKey: keyof RenewalRecord['docsUploaded']
  ) => Promise<void>;
  onSubmitRenewal: (applicationId: string) => Promise<void>;
  isBusy: boolean;
  authError?: string | null;
}

const STATUS_BADGE: Record<DashboardApplicationStatus, string> = {
  Submitted: 'border-blue-200 bg-blue-50 text-blue-800',
  'Document Verification': 'border-sky-200 bg-sky-50 text-sky-800',
  'Under Review': 'border-indigo-200 bg-indigo-50 text-indigo-800',
  'Decision Pending': 'border-violet-200 bg-violet-50 text-violet-800',
  'Status not confirmed': 'border-slate-300 bg-slate-100 text-slate-700',
  'Under Process': 'border-blue-200 bg-blue-50 text-blue-800',
  'Interview Scheduled': 'border-amber-300 bg-amber-50 text-amber-900',
  Awarded: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  Rejected: 'border-rose-200 bg-rose-50 text-rose-800',
};

const STATUS_TOOLTIPS: Record<DashboardApplicationStatus, string> = {
  Submitted:
    'Your application was submitted through EduBridge. Does not confirm real-time progress on the provider portal.',
  'Document Verification':
    'Student-recorded stage indicating documents/nodal verification are being checked. No interview is implied.',
  'Under Review':
    'Student-recorded stage indicating the scholarship authority is reviewing eligibility and merit.',
  'Decision Pending':
    'Student-recorded stage indicating screening is complete and final award results are awaited.',
  'Status not confirmed':
    'EduBridge does not have a live status sync from this scholarship portal. Check the official portal directly.',
  'Under Process':
    'Legacy in-progress label. Live status is not confirmed with the scholarship provider.',
  'Interview Scheduled':
    'Shown only for scholarships with an interview stage once reached. Student-recorded unless explicitly synced; confirm exact dates on the official portal.',
  Awarded:
    'Student-confirmed award. Means you marked that you won this scholarship—EduBridge has not independently verified it with the provider.',
  Rejected:
    'Student-recorded outcome indicating this application was not selected.',
};

const TIMELINE_STEPS: Array<{ month: RenewalRecord['timelineMonth']; label: string }> = [
  { month: 0, label: 'Awarded (M0)' },
  { month: 9, label: 'Pre-Alert (M9)' },
  { month: 11, label: 'Window Open (M11)' },
  { month: 12, label: 'Final Week (M12)' },
];

export const Page5StudentDashboard: React.FC<Page5StudentDashboardProps> = ({
  session,
  profile,
  gapData,
  scholarships,
  applications,
  onLoginStudent,
  onDemoQuickLogin,
  onNavigateRegister,
  onNavigateRecommendations,
  onUpdateApplicationStatus,
  onArmRenewal,
  onDisarmRenewal,
  onAdvanceRenewalTimeline,
  onUpdateRenewalFields,
  onToggleRenewalDoc,
  onSubmitRenewal,
  isBusy,
  authError,
}) => {
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showStatusGuide, setShowStatusGuide] = useState(false);

  const hasProcessInterview = (app: StudentApplicationRecord) => {
    const matchedSch = scholarships.find((s) => s.id === app.scholarshipId);
    return getScholarshipProcessConfig(app.scholarshipId, matchedSch?.interviewRounds).hasInterview;
  };

  const [selectedAppId, setSelectedAppId] = useState<string>(
    () =>
      (
        applications.find(
          (a) => a.status === 'Interview Scheduled' && hasProcessInterview(a)
        ) || applications[0]
      )?.id || ''
  );
  const [prepTab, setPrepTab] = useState<'video' | 'pdf' | 'mcq'>('video');
  const [prepPkg, setPrepPkg] = useState<InterviewPrepPackage | null>(null);
  const [loadingPrep, setLoadingPrep] = useState(false);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    if (applications.length > 0 && !applications.some((a) => a.id === selectedAppId)) {
      const preferred =
        applications.find((a) => a.status === 'Interview Scheduled' && hasProcessInterview(a)) ||
        applications[0];
      setSelectedAppId(preferred.id);
    }
  }, [applications, selectedAppId, scholarships]);

  const activeApp = useMemo(
    () => applications.find((a) => a.id === selectedAppId) || applications[0] || null,
    [applications, selectedAppId]
  );

  const activeScholarship = useMemo(
    () => scholarships.find((s) => s.id === activeApp?.scholarshipId) || null,
    [scholarships, activeApp?.scholarshipId]
  );

  const activeProcess = useMemo(
    () =>
      activeApp
        ? getScholarshipProcessConfig(activeApp.scholarshipId, activeScholarship?.interviewRounds)
        : null,
    [activeApp, activeScholarship]
  );

  useEffect(() => {
    let cancelled = false;
    if (
      !activeApp ||
      !activeScholarship ||
      !activeProcess?.hasInterview ||
      activeApp.status !== 'Interview Scheduled'
    ) {
      setPrepPkg(null);
      return;
    }
    setLoadingPrep(true);
    setMcqAnswers({});
    fetchInterviewPrepPackage(
      profile,
      activeScholarship,
      gapData,
      activeApp.activeRoundNumber || 1
    )
      .then((pkg) => {
        if (!cancelled) setPrepPkg(pkg);
      })
      .finally(() => {
        if (!cancelled) setLoadingPrep(false);
      });
    return () => {
      cancelled = true;
    };
  }, [
    activeApp?.id,
    activeApp?.status,
    activeApp?.activeRoundNumber,
    activeScholarship,
    activeProcess?.hasInterview,
    profile,
    gapData,
  ]);

  const handleDownloadPdf = () => {
    if (!prepPkg) return;
    const blob = buildInterviewNotesPdfBlob(prepPkg);
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `EduBridge_Interview_Notes_${prepPkg.scholarshipId}_R${prepPkg.roundNumber}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  if (!session) {
    return (
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="grid gap-6 md:grid-cols-12">
          {/* Returning Student Login */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await onLoginStudent(loginEmail, loginPassword);
            }}
            className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 md:col-span-7"
          >
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                Page 5 · Student Login &amp; Home Dashboard
              </p>
              <h1 className="mt-1.5 text-2xl font-bold text-[#0F2744]">
                Sign In to Your EduBridge Dashboard
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Track submitted applications, launch your Interview Prep Co-Pilot, and manage next-year scholarship renewals.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800"
              >
                {authError}
              </div>
            )}

            <div>
              <label htmlFor="login-email" className="mb-1 block text-xs font-semibold text-slate-700">
                Registered Email
              </label>
              <input
                id="login-email"
                type="email"
                required
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="student@college.edu.in"
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400"
              />
            </div>

            <div>
              <label htmlFor="login-password" className="mb-1 block text-xs font-semibold text-slate-700">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <button
                type="submit"
                disabled={isBusy}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                {isBusy ? 'Signing In…' : 'Student Login'}
              </button>

              <button
                type="button"
                onClick={onNavigateRegister}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:underline"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                New Student? Register Now
              </button>
            </div>
          </form>

          {/* Evaluator Demo Quick-Login */}
          <div className="flex flex-col justify-between space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-6 md:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-700">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Evaluator Demo Quick-Login
              </div>
              <h2 className="text-lg font-bold text-[#0F2744]">
                Inspect a Live Multi-Status Student Account
              </h2>
              <p className="text-xs leading-relaxed text-slate-600">
                Sign directly into a pre-seeded SQLite student account containing applications in Document Verification, Interview Scheduled (only for interview-based schemes), Awarded (with Year-2 renewal tracker), and Rejected states.
              </p>

              <div className="space-y-2 pt-1">
                {SAMPLE_PROFILES.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    disabled={isBusy}
                    onClick={() => void onDemoQuickLogin(preset.id)}
                    className="w-full rounded-lg border border-slate-300 bg-white p-3 text-left transition hover:border-[#1D4ED8] hover:bg-blue-50/40 disabled:opacity-50"
                  >
                    <div className="text-xs font-bold text-[#0F2744]">
                      Quick-Login as {preset.profile.fullName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-600">{preset.tagline}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const inProgressCount = applications.filter((a) => isInProgressStatus(a.status)).length;
  const interviewApps = applications.filter(
    (a) => a.status === 'Interview Scheduled' && hasProcessInterview(a)
  );
  const awardedApps = applications.filter((a) => a.status === 'Awarded');
  const awardedTotalINR = awardedApps.reduce((sum, a) => sum + a.awardAmountINR, 0);

  const mcqAnsweredCount = prepPkg
    ? prepPkg.mcqs.filter((q) => mcqAnswers[q.id] !== undefined).length
    : 0;
  const mcqCorrectCount = prepPkg
    ? prepPkg.mcqs.filter((q) => mcqAnswers[q.id] === q.correctIndex).length
    : 0;

  return (
    <div className="space-y-6">
      {/* Header & Summary KPIs */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              Page 5 · Student Home Dashboard
            </p>
            <h1 className="mt-1 text-2xl font-bold text-[#0F2744]">
              Welcome back, {session.student.fullName}
            </h1>
            <p className="mt-0.5 text-xs text-slate-600">
              {profile.degreeProgram} ({profile.branchStream}) · {profile.institutionName} ·{' '}
              {profile.scoreValue} {profile.scoreType} · {profile.domicileState}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowStatusGuide((prev) => !prev)}
              aria-expanded={showStatusGuide}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Info className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
              Button &amp; Status Guide
              {showStatusGuide ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={onNavigateRecommendations}
              className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
            >
              Find More Eligible Scholarships
            </button>
          </div>
        </div>

        <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs text-slate-500">Total Applied</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#0F2744] tabular-nums">
              {applications.length}
            </div>
          </div>
          <div
            title="Includes Submitted, Document Verification, Under Review, Decision Pending, and Status not confirmed."
            className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
          >
            <div className="text-xs text-slate-500">In Progress</div>
            <div className="mt-1 font-mono text-2xl font-bold text-[#1D4ED8] tabular-nums">
              {inProgressCount}
            </div>
          </div>
          <div
            title="Counts only scholarships whose configured selection process includes an interview and have reached that stage."
            className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
          >
            <div className="text-xs text-slate-500">Interview Scheduled</div>
            <div className="mt-1 font-mono text-2xl font-bold text-amber-700 tabular-nums">
              {interviewApps.length}
            </div>
          </div>
          <div
            title="Awards confirmed by the student in the dashboard (not independently verified with providers)."
            className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
          >
            <div className="text-xs text-slate-500">Awarded (Self-Reported)</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              {awardedApps.length}
            </div>
          </div>
          <div
            title="Sum of annual grants for student-confirmed awards."
            className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
          >
            <div className="text-xs text-slate-500">Confirmed Annual Grant</div>
            <div className="mt-1 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
              ₹{awardedTotalINR.toLocaleString('en-IN')}
            </div>
          </div>
        </div>

        {showStatusGuide && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 space-y-2">
            <div className="font-bold text-[#0F2744]">
              How Dashboard Statuses &amp; Buttons Work (What Changes vs. What Is Not Confirmed)
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <div>
                <span className="font-semibold text-[#0F2744]">Inspecting / Open Detail:</span> Switches which scholarship appears in the detail panel below. Does not submit or change any application status.
              </div>
              <div>
                <span className="font-semibold text-[#0F2744]">Non-Interview Stages (Submitted, Document Verification, Under Review, Decision Pending, Status not confirmed):</span> Track progress based on each scholarship&apos;s actual process. Does not pull live status from NSP/AICTE/provider portals unless confirmed by you.
              </div>
              <div>
                <span className="font-semibold text-[#0F2744]">Interview Scheduled:</span> Available only for scholarships whose selection process includes an interview, once your workflow reaches that stage. Confirm actual interview dates on the official portal.
              </div>
              <div>
                <span className="font-semibold text-[#0F2744]">Mark Awarded:</span> Records in EduBridge that you independently confirmed winning the award. It does not verify the award with the scholarship provider. Click <span className="font-semibold">Undo Mark Awarded</span> if clicked by mistake.
              </div>
              <div className="md:col-span-2">
                <span className="font-semibold text-[#0F2744]">Arm Renewal:</span> Unlocked only after you mark a renewable scholarship as Awarded. Sets up Year-2 renewal reminders and checklists inside EduBridge; it does not submit a renewal on the provider portal. Click <span className="font-semibold">Undo Arm Renewal</span> anytime to turn it off.
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Pending Process & Interview Alert Banner */}
      {interviewApps.length > 0 && (
        <section
          role="status"
          aria-live="polite"
          className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <div className="flex items-start gap-3">
            <BellRing className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-amber-950">
                Pending Interview Alert: {interviewApps.length} Scholarship Evaluation Round(s) Scheduled
              </h2>
              <p className="mt-0.5 text-xs text-amber-900">
                {interviewApps
                  .map((a) => `${a.scholarshipName} (${a.interviewWindowLabel})`)
                  .join(' · ')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSelectedAppId(interviewApps[0].id)}
            className="rounded-lg bg-[#0F2744] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#173761]"
          >
            Launch Interview Prep Co-Pilot
          </button>
        </section>
      )}

      {/* Applied Scholarships Table */}
      <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-6 py-4">
          <h2 className="text-base font-bold text-[#0F2744]">
            My Applied Scholarships ({applications.length})
          </h2>
          <span className="text-xs text-slate-500">
            Select a row to inspect submitted data, update self-reported stages, prep for interviews (when applicable), or arm Year-2 renewals after award confirmation
          </span>
        </div>

        {applications.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            No applications submitted yet. Browse recommendations and run the autonomous application agent to submit your first batch.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3">Scholarship</th>
                  <th className="px-4 py-3">Tracking ID</th>
                  <th className="px-4 py-3">Award</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Milestone / Renewal Date</th>
                  <th className="px-5 py-3 text-right">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {applications.map((app) => {
                  const selected = activeApp?.id === app.id;
                  return (
                    <tr
                      key={app.id}
                      className={`transition ${
                        selected ? 'bg-blue-50/50' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      <td className="px-5 py-3.5">
                        <div className="font-semibold text-[#0F2744]">{app.scholarshipName}</div>
                        <div className="text-xs text-slate-500">{app.provider}</div>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-slate-700 tabular-nums">
                        {app.trackingId}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                        {app.awardLabel}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          title={STATUS_TOOLTIPS[app.status]}
                          className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${STATUS_BADGE[app.status]}`}
                        >
                          {app.status}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                        {app.status === 'Awarded' && app.nextRenewalDate
                          ? `Next Renewal: ${app.nextRenewalDate}`
                          : app.interviewWindowLabel}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          title={
                            selected
                              ? 'Currently inspecting this application in the detail panel below. Does not modify application status.'
                              : 'Open this application below to inspect fields, documents, and tracking actions.'
                          }
                          onClick={() => setSelectedAppId(app.id)}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                            selected
                              ? 'border-[#1D4ED8] bg-[#1D4ED8] text-white'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {selected ? 'Inspecting' : 'Open Detail'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Per-Scholarship Detail View */}
      {activeApp && activeProcess && (
        <section
          aria-label="Selected application detail view"
          className="space-y-6 rounded-xl border border-slate-200 bg-white p-6"
        >
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-[#0F2744]">
                  {activeApp.scholarshipName}
                </h2>
                <span
                  title={STATUS_TOOLTIPS[activeApp.status]}
                  className={`rounded-md border px-2.5 py-0.5 text-xs font-semibold ${STATUS_BADGE[activeApp.status]}`}
                >
                  {activeApp.status}
                </span>
              </div>
              <p className="font-mono text-xs text-slate-500 tabular-nums">
                Tracking ID: {activeApp.trackingId} · {activeApp.provider} · {activeApp.awardLabel}
              </p>
              <p className="text-xs text-slate-600">
                <span className="font-semibold text-slate-700">Selection Process:</span>{' '}
                {activeProcess.stages.join(' → ')} ·{' '}
                <span className="font-medium text-slate-700">
                  {activeProcess.hasInterview
                    ? 'Includes interview stage'
                    : 'No interview in scheme process'}
                </span>
              </p>
            </div>

            {/* Process-Conditional Tracking Controls */}
            {(() => {
              const nextStage = getNextStageOption(activeApp.status, activeProcess);
              const isTerminal = activeApp.status === 'Awarded' || activeApp.status === 'Rejected';
              const canMarkAwarded = !isTerminal;
              const canArmRenewal =
                activeApp.status === 'Awarded' &&
                Boolean(activeScholarship?.renewalPolicy.renewable) &&
                !activeApp.renewal;

              return (
                <div className="flex flex-col items-end gap-1.5">
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {nextStage && (
                      <button
                        type="button"
                        disabled={isBusy}
                        title={
                          nextStage === 'Interview Scheduled'
                            ? 'Records that you reached the interview stage for this interview-enabled scheme. Does not schedule or confirm an interview date with the provider.'
                            : `Advances your dashboard record to ${nextStage} based on your official portal update.`
                        }
                        onClick={() => void onUpdateApplicationStatus(activeApp.id, nextStage)}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                          nextStage === 'Interview Scheduled'
                            ? 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                            : 'border-slate-300 bg-white text-[#0F2744] hover:bg-slate-50'
                        }`}
                      >
                        {nextStage === 'Interview Scheduled'
                          ? 'Record → Interview Scheduled'
                          : `Record Stage → ${nextStage}`}
                      </button>
                    )}

                    {!isTerminal && activeApp.status !== 'Status not confirmed' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Marks live portal status as unknown when EduBridge cannot confirm progress with the scholarship portal."
                        onClick={() =>
                          void onUpdateApplicationStatus(activeApp.id, 'Status not confirmed')
                        }
                        className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Status Not Confirmed
                      </button>
                    )}

                    {canMarkAwarded && (
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Student-confirmed action: records that you confirmed winning this scholarship. Does not verify the award with the provider."
                        onClick={() => void onUpdateApplicationStatus(activeApp.id, 'Awarded')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                      >
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark Awarded
                      </button>
                    )}

                    {canArmRenewal && (
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Activates Year-2 renewal reminders and continuation checklists after you confirm winning this renewable award."
                        onClick={() => void onArmRenewal(activeApp.id)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F2744] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173761]"
                      >
                        <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
                        Arm Renewal
                      </button>
                    )}

                    {activeApp.status === 'Awarded' && activeApp.renewal && (
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Disarms the Year-2 renewal reminder and checklist if you armed renewal by mistake."
                        onClick={() => void onDisarmRenewal(activeApp.id)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Undo Arm Renewal
                      </button>
                    )}

                    {activeApp.status === 'Awarded' && (
                      <button
                        type="button"
                        disabled={isBusy}
                        title="Reverts Awarded back to Status not confirmed (and clears any local renewal tracker) if clicked by mistake."
                        onClick={() =>
                          void onUpdateApplicationStatus(activeApp.id, 'Status not confirmed')
                        }
                        className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                      >
                        Undo Mark Awarded
                      </button>
                    )}
                  </div>

                  {activeApp.status === 'Awarded' &&
                    activeScholarship &&
                    !activeScholarship.renewalPolicy.renewable && (
                      <span className="text-[11px] text-slate-500">
                        One-time / non-renewable grant (renewal tracking not applicable)
                      </span>
                    )}
                  {canMarkAwarded && (
                    <span className="text-[11px] text-slate-500">
                      Student-confirmed updates only — EduBridge does not verify results with portals.
                    </span>
                  )}
                </div>
              );
            })()}
          </div>

          {/* 1. Interview Prep Co-Pilot (Unlocked ONLY when scheme has an interview and status is Interview Scheduled) */}
          {activeProcess.hasInterview && activeApp.status === 'Interview Scheduled' && (
            <div className="space-y-4 rounded-xl border border-blue-200 bg-slate-50 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
                <div>
                  <h3 className="text-base font-bold text-[#0F2744]">
                    Interview Prep Co-Pilot — Round {activeApp.activeRoundNumber}
                  </h3>
                  <p className="text-xs text-slate-600">
                    Personalized Video Guide, downloadable PDF brief, and Clarity MCQs grounded in your submitted profile &amp; essays.
                  </p>
                </div>

                <div role="tablist" aria-label="Interview preparation modules" className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={prepTab === 'video'}
                    onClick={() => setPrepTab('video')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      prepTab === 'video'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Video Guide
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={prepTab === 'pdf'}
                    onClick={() => setPrepTab('pdf')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      prepTab === 'pdf'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    PDF Notes
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={prepTab === 'mcq'}
                    onClick={() => setPrepTab('mcq')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      prepTab === 'mcq'
                        ? 'bg-[#1D4ED8] text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    Clarity MCQs ({mcqCorrectCount}/{prepPkg?.mcqs.length || 5})
                  </button>
                </div>
              </div>

              {loadingPrep || !prepPkg ? (
                <p className="py-8 text-center text-sm text-slate-600">
                  Generating tailored interview preparation package…
                </p>
              ) : (
                <div>
                  {prepTab === 'video' && (
                    <VideoGuidePlayer
                      title={prepPkg.videoGuide.title}
                      scenes={prepPkg.videoGuide.scenes}
                    />
                  )}

                  {prepTab === 'pdf' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3">
                        <span className="text-xs text-slate-600">
                          Download your personalized panel preparation brief as a formatted PDF.
                        </span>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={handleDownloadPdf}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                          >
                            <Download className="h-3.5 w-3.5" aria-hidden="true" />
                            Download PDF Notes
                          </button>
                          <button
                            type="button"
                            onClick={() => window.print()}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                            Print
                          </button>
                        </div>
                      </div>

                      <div className="space-y-4 rounded-lg border border-slate-200 bg-white p-5 text-sm">
                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#1D4ED8]">
                            Executive Summary
                          </h4>
                          <p className="mt-1 text-slate-700">
                            {prepPkg.pdfNotes.executiveSummary}
                          </p>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-700">
                            Key Talking Points
                          </h4>
                          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-700">
                            {prepPkg.pdfNotes.keyTalkingPoints.map((pt) => (
                              <li key={pt}>{pt}</li>
                            ))}
                          </ul>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-[#0F2744]">
                            Consistency With Submitted Application
                          </h4>
                          <div className="mt-2 grid gap-2.5 md:grid-cols-3">
                            {prepPkg.pdfNotes.applicationAlignment.map((al) => (
                              <div
                                key={al.topic}
                                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                              >
                                <div className="font-bold text-[#0F2744]">{al.topic}</div>
                                <p className="mt-1 text-slate-700">{al.submittedHighlight}</p>
                                <p className="mt-1.5 font-medium text-emerald-800">{al.panelAdvice}</p>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800">
                            Likely Panel Questions &amp; Frameworks
                          </h4>
                          <div className="mt-2 space-y-2">
                            {prepPkg.pdfNotes.likelyQuestions.map((q) => (
                              <div
                                key={q.question}
                                className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                              >
                                <div className="font-bold text-[#0F2744]">Q: {q.question}</div>
                                <p className="mt-1 text-slate-700">
                                  Strategy: {q.suggestedApproach}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {prepTab === 'mcq' && (
                    <div className="space-y-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-white px-4 py-3 text-xs">
                        <span className="text-slate-700">
                          Test factual recall, essay consistency, and clarity of thought before your panel.
                        </span>
                        <span className="font-mono font-bold text-[#0F2744] tabular-nums">
                          Score: {mcqCorrectCount} / {prepPkg.mcqs.length} ({mcqAnsweredCount} answered)
                        </span>
                      </div>

                      {prepPkg.mcqs.map((q, idx) => {
                        const chosen = mcqAnswers[q.id];
                        const isAnswered = chosen !== undefined;
                        return (
                          <fieldset
                            key={q.id}
                            className="rounded-lg border border-slate-200 bg-white p-4"
                          >
                            <legend className="mb-2 flex flex-wrap items-center gap-2 text-sm font-bold text-[#0F2744]">
                              <span className="rounded border border-blue-200 bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] text-[#1D4ED8]">
                                Q{idx + 1} · {q.groundingTag}
                              </span>
                              <span>{q.question}</span>
                            </legend>

                            <div className="space-y-2">
                              {q.options.map((opt, optIdx) => {
                                const selectedThis = chosen === optIdx;
                                const isCorrectOpt = optIdx === q.correctIndex;
                                let btnStyle =
                                  'border-slate-200 bg-slate-50 text-slate-800 hover:border-[#1D4ED8]';
                                if (isAnswered) {
                                  if (isCorrectOpt) {
                                    btnStyle =
                                      'border-emerald-300 bg-emerald-50 text-emerald-900 font-semibold';
                                  } else if (selectedThis) {
                                    btnStyle = 'border-rose-300 bg-rose-50 text-rose-900';
                                  }
                                }
                                return (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() =>
                                      setMcqAnswers((prev) => ({ ...prev, [q.id]: optIdx }))
                                    }
                                    className={`flex w-full items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${btnStyle}`}
                                  >
                                    <span>{opt}</span>
                                    {isAnswered && isCorrectOpt && (
                                      <CheckCircle2
                                        className="h-4 w-4 shrink-0 text-emerald-600"
                                        aria-hidden="true"
                                      />
                                    )}
                                    {isAnswered && selectedThis && !isCorrectOpt && (
                                      <XCircle
                                        className="h-4 w-4 shrink-0 text-rose-600"
                                        aria-hidden="true"
                                      />
                                    )}
                                  </button>
                                );
                              })}
                            </div>

                            {isAnswered && (
                              <p className="mt-2.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-700">
                                <strong className="text-[#1D4ED8]">Explanation:</strong>{' '}
                                {q.explanation}
                              </p>
                            )}
                          </fieldset>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* 2. Next-Year Renewal Tracker (Unlocked when Awarded) */}
          {activeApp.status === 'Awarded' && activeApp.renewal && activeScholarship && (
            <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/30 p-5">
              {(() => {
                const rec = activeApp.renewal!;
                const banner = getRenewalNotificationBanner(rec, activeScholarship);
                const allDocsDone =
                  rec.docsUploaded.latestMarksheet &&
                  rec.docsUploaded.updatedIncomeCert &&
                  rec.docsUploaded.bonafideContinuation;

                const bannerStyles =
                  banner.level === 'success'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : banner.level === 'urgent'
                      ? 'border-rose-300 bg-rose-50 text-rose-900'
                      : banner.level === 'warning'
                        ? 'border-amber-300 bg-amber-50 text-amber-900'
                        : 'border-blue-200 bg-blue-50 text-blue-900';

                return (
                  <>
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-800">
                          <CalendarClock className="h-4 w-4" aria-hidden="true" />
                          Proactive Next-Year Renewal Tracker
                        </div>
                        <h3 className="mt-1 text-lg font-bold text-[#0F2744]">
                          Next-Year Renewal Date:{' '}
                          <span className="font-mono tabular-nums">
                            {activeApp.nextRenewalDate || '2027-08-15'}
                          </span>
                        </h3>
                        <p className="text-xs text-slate-600 tabular-nums">
                          Min Renewal CGPA: {activeScholarship.renewalPolicy.minRenewalCGPA} · Max Family Income: ₹
                          {activeScholarship.renewalPolicy.maxRenewalIncomeLPA} LPA
                        </p>
                      </div>

                      {activeScholarship.renewalPolicy.renewable && !rec.renewalSubmitted && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onAdvanceRenewalTimeline(activeApp.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F2744] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#173761] disabled:opacity-50"
                        >
                          <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                          Simulate Next Year Renewal Window
                        </button>
                      )}
                    </div>

                    {activeScholarship.renewalPolicy.renewable && (
                      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {TIMELINE_STEPS.map((st) => {
                          const active = rec.timelineMonth >= st.month;
                          return (
                            <div
                              key={st.month}
                              className={`rounded-lg border px-2.5 py-1.5 text-center text-xs font-semibold ${
                                active
                                  ? 'border-[#1D4ED8] bg-blue-50 text-[#0F2744]'
                                  : 'border-slate-200 bg-white text-slate-400'
                              }`}
                            >
                              {st.label}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div
                      role="status"
                      aria-live="polite"
                      className={`flex items-start gap-3 rounded-lg border p-3.5 ${bannerStyles}`}
                    >
                      <Bell className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-bold">{banner.headline}</div>
                        <p className="mt-0.5 text-xs">{banner.subtext}</p>
                      </div>
                    </div>

                    {activeScholarship.renewalPolicy.renewable && (
                      <>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                          <div>
                            <label
                              htmlFor={`ren-cgpa-${activeApp.id}`}
                              className="mb-1 block text-xs font-semibold text-slate-700"
                            >
                              Latest Year-End CGPA
                            </label>
                            <input
                              id={`ren-cgpa-${activeApp.id}`}
                              type="number"
                              step="0.1"
                              min="0"
                              max="10"
                              disabled={rec.renewalSubmitted}
                              value={rec.latestCGPA}
                              onChange={(e) =>
                                void onUpdateRenewalFields(activeApp.id, {
                                  latestCGPA: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`ren-backlogs-${activeApp.id}`}
                              className="mb-1 block text-xs font-semibold text-slate-700"
                            >
                              Active Backlogs
                            </label>
                            <input
                              id={`ren-backlogs-${activeApp.id}`}
                              type="number"
                              min="0"
                              disabled={rec.renewalSubmitted}
                              value={rec.backlogsCount}
                              onChange={(e) =>
                                void onUpdateRenewalFields(activeApp.id, {
                                  backlogsCount: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`ren-income-${activeApp.id}`}
                              className="mb-1 block text-xs font-semibold text-slate-700"
                            >
                              Updated Income (LPA)
                            </label>
                            <input
                              id={`ren-income-${activeApp.id}`}
                              type="number"
                              step="0.1"
                              min="0"
                              disabled={rec.renewalSubmitted}
                              value={rec.updatedIncomeLPA}
                              onChange={(e) =>
                                void onUpdateRenewalFields(activeApp.id, {
                                  updatedIncomeLPA: Number(e.target.value),
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                            />
                          </div>
                          <div>
                            <label
                              htmlFor={`ren-promo-${activeApp.id}`}
                              className="mb-1 block text-xs font-semibold text-slate-700"
                            >
                              Promotion Status
                            </label>
                            <input
                              id={`ren-promo-${activeApp.id}`}
                              type="text"
                              disabled={rec.renewalSubmitted}
                              value={rec.promotedToYear}
                              onChange={(e) =>
                                void onUpdateRenewalFields(activeApp.id, {
                                  promotedToYear: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                            />
                          </div>
                        </div>

                        <div className="grid gap-3 md:grid-cols-3">
                          {(
                            [
                              ['latestMarksheet', 'Latest Year Marksheet'],
                              ['updatedIncomeCert', 'Updated Family Income Cert'],
                              ['bonafideContinuation', 'Bonafide Continuation Proof'],
                            ] as const
                          ).map(([key, label]) => {
                            const done = rec.docsUploaded[key];
                            return (
                              <button
                                key={key}
                                type="button"
                                disabled={rec.renewalSubmitted}
                                onClick={() => void onToggleRenewalDoc(activeApp.id, key)}
                                className={`flex items-center justify-between rounded-lg border p-3 text-left text-xs font-semibold transition ${
                                  done
                                    ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                                    : 'border-slate-300 bg-white text-slate-700 hover:border-[#1D4ED8]'
                                }`}
                              >
                                <span>{label}</span>
                                {done ? (
                                  <CheckCircle2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                                ) : (
                                  <Upload className="h-4 w-4 text-slate-400" aria-hidden="true" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <div className="rounded-lg border border-slate-200 bg-white p-3.5">
                          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-[#0F2744]">
                            <RefreshCw className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                            Renewal Eligibility Criteria Check ({rec.eligibilityStatus.toUpperCase()})
                          </div>
                          <ul className="space-y-1 text-xs text-slate-700">
                            {rec.agentGuidance.map((g) => (
                              <li key={g} className="flex items-start gap-1.5">
                                {rec.eligibilityStatus === 'eligible' ? (
                                  <CheckCircle2
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                                    aria-hidden="true"
                                  />
                                ) : (
                                  <AlertTriangle
                                    className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600"
                                    aria-hidden="true"
                                  />
                                )}
                                <span>{g}</span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        {!rec.renewalSubmitted && (
                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={!allDocsDone || rec.eligibilityStatus === 'ineligible' || isBusy}
                              onClick={() => void onSubmitRenewal(activeApp.id)}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-40"
                            >
                              <Send className="h-3.5 w-3.5" aria-hidden="true" />
                              Submit Year-2 Renewal Application
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </>
                );
              })()}
            </div>
          )}

          {/* 3. Submitted Payload, Documents & Audit Trace (Always visible in detail view) */}
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                Submitted Portal Payload
              </h3>
              <dl className="space-y-1.5 text-xs">
                {Object.entries(activeApp.mappedPayload).map(([k, v]) => (
                  <div key={k} className="flex justify-between gap-3 border-b border-slate-200 pb-1">
                    <dt className="font-mono text-slate-500">{k}</dt>
                    <dd className="text-right font-medium text-slate-800">{v}</dd>
                  </div>
                ))}
              </dl>
            </div>

            <div className="space-y-4">
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                  Verified Documents Attached ({activeApp.attachedDocs.length})
                </h3>
                <ul className="space-y-1.5 text-xs">
                  {activeApp.attachedDocs.map((doc) => (
                    <li
                      key={`${doc.label}-${doc.fileName}`}
                      className="flex items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <span className="font-medium text-slate-700">{doc.label}</span>
                      <span className="font-mono text-[11px] text-emerald-700">{doc.fileName}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-600">
                  Application Decision Trace
                </h3>
                <ul className="space-y-2 text-xs">
                  {activeApp.agentLogs.map((log, i) => (
                    <li key={`${log.timestamp}-${i}`} className="border-b border-slate-200 pb-1.5 last:border-none last:pb-0">
                      <div className="font-semibold text-[#0F2744]">{log.title}</div>
                      <p className="text-slate-600">{log.detail}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
