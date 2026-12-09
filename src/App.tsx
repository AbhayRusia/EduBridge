import { useEffect, useState } from 'react';
import { Activity, GraduationCap, LogIn, LogOut } from 'lucide-react';
import type {
  AgentLogEntry,
  AgentLogType,
  AppRoutePath,
  BatchSelectionResult,
  CollectedGapData,
  DashboardApplicationStatus,
  GapRequirement,
  PreparedApplication,
  RenewalRecord,
  Scholarship,
  StudentAccountSession,
  StudentApplicationRecord,
  StudentProfile,
  WorkflowStage,
} from './types/edubridge';
import { EMPTY_PROFILE, SAMPLE_PROFILES } from './data/sampleProfiles';
import {
  defaultLabelForStatus,
  getInitialApplicationTrackingState,
  statusToPipelineStage,
  validateStatusTransition,
} from './core/applicationProcess';
import { createInitialGapData } from './core/gapEngine';
import { createInitialRenewalRecord, evaluateRenewalRecord } from './core/renewalEngine';
import {
  demoLoginStudent,
  draftSopAnswer,
  fetchCurrentSession,
  fetchHealthStatus,
  fetchScholarshipsCatalog,
  loginStudent,
  logoutStudent,
  patchStudentApplication,
  persistStudentApplications,
  prepareSandboxApplication,
  registerStudent,
  runMatchingAgent,
  saveStudentProfileRemote,
  submitSandboxApplication,
} from './lib/apiClient';
import { AgentActivityLog } from './components/AgentActivityLog';
import { OfficialCatalogPanel } from './components/OfficialCatalogPanel';
import { Page1LandingDirectory } from './components/Page1LandingDirectory';
import { Stage1Onboarding } from './components/Stage1Onboarding';
import { Stage2Matching } from './components/Stage2Matching';
import { Stage3GapCollector } from './components/Stage3GapCollector';
import { Stage4AutoApply } from './components/Stage4AutoApply';
import { Page5StudentDashboard } from './components/Page5StudentDashboard';

const VALID_ROUTES: AppRoutePath[] = [
  '/',
  '/onboarding',
  '/recommendations',
  '/gaps',
  '/dashboard',
  '/catalog',
];

function normalizeRoute(pathname: string): AppRoutePath {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return VALID_ROUTES.includes(clean as AppRoutePath) ? (clean as AppRoutePath) : '/';
}

const SESSION_TOKEN_KEY = 'edubridge_session_token_v1';
const ONBOARDING_DRAFT_KEY = 'edubridge_onboarding_draft_v1';

function readStoredToken(): string | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(SESSION_TOKEN_KEY) : null;
  } catch {
    return null;
  }
}

function writeStoredToken(token: string | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (token) {
      window.localStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

function readOnboardingDraft(): StudentProfile | null {
  try {
    if (typeof window === 'undefined') return null;
    const raw = window.localStorage.getItem(ONBOARDING_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StudentProfile;
    if (!parsed || typeof parsed !== 'object') return null;
    return { ...EMPTY_PROFILE, ...parsed };
  } catch {
    return null;
  }
}

function writeOnboardingDraft(profile: StudentProfile | null): void {
  try {
    if (typeof window === 'undefined') return;
    if (profile) {
      window.localStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(profile));
    } else {
      window.localStorage.removeItem(ONBOARDING_DRAFT_KEY);
    }
  } catch {
    // Ignore storage quota issues
  }
}

export function App() {
  const [route, setRoute] = useState<AppRoutePath>(() =>
    typeof window !== 'undefined' ? normalizeRoute(window.location.pathname) : '/'
  );
  const [gapsStep, setGapsStep] = useState<'collect' | 'execute'>('collect');
  const [showLogDrawer, setShowLogDrawer] = useState(false);

  const [session, setSession] = useState<StudentAccountSession | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [profile, setProfile] = useState<StudentProfile>(() => readOnboardingDraft() ?? EMPTY_PROFILE);
  const [gapData, setGapData] = useState<CollectedGapData>(() => createInitialGapData());
  const [applications, setApplications] = useState<StudentApplicationRecord[]>([]);

  const [scholarships, setScholarships] = useState<Scholarship[]>([]);
  const [batchResult, setBatchResult] = useState<BatchSelectionResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [preparedApps, setPreparedApps] = useState<PreparedApplication[]>([]);

  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [isRunningAgent, setIsRunningAgent] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    completed: number;
    total: number;
    label: string;
  } | null>(null);

  const navigate = (nextRoute: AppRoutePath) => {
    setRoute(nextRoute);
    setAuthError(null);
    if (typeof window !== 'undefined' && window.location.pathname !== nextRoute) {
      window.history.pushState({}, '', nextRoute);
      window.scrollTo?.({ top: 0, behavior: 'smooth' });
    }
  };

  useEffect(() => {
    const handlePop = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowLogDrawer(false);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  useEffect(() => {
    void fetchHealthStatus();
    fetchScholarshipsCatalog()
      .then((list) => setScholarships(list))
      .catch(() => {});

    const savedToken = readStoredToken();
    if (savedToken) {
      fetchCurrentSession(savedToken)
        .then((restored) => {
          if (restored) {
            setSession({ token: savedToken, student: restored.student });
            setProfile(restored.student.profile);
            setGapData(restored.student.gapData);
            setApplications(restored.applications);
            writeOnboardingDraft(null);
          } else {
            writeStoredToken(null);
          }
        })
        .catch(() => {
          writeStoredToken(null);
        });
    }
  }, []);

  const appendLog = (
    logStage: WorkflowStage,
    type: AgentLogType,
    title: string,
    detail: string,
    toolName?: string
  ) => {
    const entry: AgentLogEntry = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: new Date().toLocaleTimeString([], {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
      stage: logStage,
      type,
      title,
      detail,
      toolName,
    };
    setLogs((prev) => [entry, ...prev].slice(0, 80));
  };

  const runMatchingForProfile = async (targetProfile: StudentProfile) => {
    setIsRunningAgent(true);
    appendLog(
      2,
      'plan',
      'Searching for Scholarships That Fit You',
      `Checking which open scholarships match ${targetProfile.fullName} (${targetProfile.scoreValue} ${targetProfile.scoreType}, ${targetProfile.category}, ₹${targetProfile.annualFamilyIncomeLPA} LPA family income).`
    );
    try {
      const result = await runMatchingAgent(targetProfile);
      setBatchResult(result);
      setSelectedIds(result.recommendedIds);
      setPreparedApps([]);
      const matchedScholarships = result.matches.map((m) => m.scholarship);
      if (matchedScholarships.length > 0) {
        setScholarships((prev) => {
          const map = new Map(prev.map((s) => [s.id, s]));
          for (const sch of matchedScholarships) map.set(sch.id, sch);
          return Array.from(map.values());
        });
      }
      appendLog(
        2,
        'success',
        `Found ${result.recommendedIds.length} Best-Fit Scholarship(s)`,
        `Checked ${result.matches.length} scholarship(s) against your profile and picked the top matches with no rule conflicts.`
      );
      return result;
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleLoadSample = (presetId: string) => {
    const found = SAMPLE_PROFILES.find((p) => p.id === presetId);
    if (!found) return;
    setProfile(found.profile);
    setGapData(createInitialGapData(found.profile));
    setBatchResult(null);
    setSelectedIds([]);
    setPreparedApps([]);
    appendLog(
      1,
      'plan',
      `Filled Sample Profile: ${found.profile.fullName}`,
      `${found.tagline}. Added 5 sample documents so you can try out the steps quickly.`
    );
  };

  const handleDemoQuickLogin = async (presetId: string) => {
    setIsRunningAgent(true);
    setAuthError(null);
    try {
      const res = await demoLoginStudent(presetId);
      writeStoredToken(res.token);
      writeOnboardingDraft(null);
      setSession({ token: res.token, student: res.student });
      setProfile(res.student.profile);
      setGapData(res.student.gapData);
      setApplications(res.applications);
      setBatchResult(null);
      setSelectedIds([]);
      setPreparedApps([]);
      appendLog(
        1,
        'success',
        `Opened Demo Account: ${res.student.fullName}`,
        `Signed in to a sample student account with ${res.applications.length} example scholarship applications to explore.`
      );
      navigate('/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Demo login failed.');
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleLoginStudent = async (email: string, password: string) => {
    setIsRunningAgent(true);
    setAuthError(null);
    try {
      const res = await loginStudent(email, password);
      writeStoredToken(res.token);
      writeOnboardingDraft(null);
      setSession({ token: res.token, student: res.student });
      setProfile(res.student.profile);
      setGapData(res.student.gapData);
      setApplications(res.applications);
      setBatchResult(null);
      setSelectedIds([]);
      setPreparedApps([]);
      appendLog(
        1,
        'success',
        `Signed In: ${res.student.fullName}`,
        `Welcome back! Loaded your saved profile and ${res.applications.length} scholarship application(s).`
      );
      navigate('/dashboard');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Invalid email or password.');
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleLogout = async () => {
    const token = session?.token;
    writeStoredToken(null);
    writeOnboardingDraft(null);
    setSession(null);
    setProfile(EMPTY_PROFILE);
    setGapData(createInitialGapData());
    setApplications([]);
    setBatchResult(null);
    setSelectedIds([]);
    setPreparedApps([]);
    if (token) {
      await logoutStudent(token);
    }
    navigate('/');
  };

  const handleProfileChange = (nextProfile: StudentProfile) => {
    setProfile(nextProfile);
    if (!session) {
      writeOnboardingDraft(nextProfile);
    }
  };

  const handleSaveOnboardingStep = async (
    stepNum: 1 | 2 | 3,
    updatedProfile: StudentProfile,
    password?: string
  ): Promise<{ syncedToAccount: boolean }> => {
    setAuthError(null);
    const existingSteps = updatedProfile.onboardingCompletedSteps || [];
    const nextSteps = Array.from(new Set<1 | 2 | 3>([...existingSteps, stepNum])).sort(
      (a, b) => a - b
    );
    const profileToSave: StudentProfile = {
      ...updatedProfile,
      onboardingCompletedSteps: nextSteps,
    };

    if (session) {
      await saveStudentProfileRemote(session.token, profileToSave, gapData);
      setProfile(profileToSave);
      setSession({
        ...session,
        student: {
          ...session.student,
          fullName: profileToSave.fullName,
          profile: profileToSave,
          gapData,
        },
      });
      writeOnboardingDraft(null);
      appendLog(
        1,
        'success',
        `Saved Step ${stepNum} of Your Profile`,
        `Saved your Step ${stepNum} details for ${profileToSave.fullName}. Completed step(s): ${nextSteps.join(', ')}.`
      );
      return { syncedToAccount: true };
    }

    if (stepNum === 1 && password && password.trim().length >= 6) {
      const res = await registerStudent({
        email: profileToSave.email,
        password,
        profile: profileToSave,
        gapData,
      });
      writeStoredToken(res.token);
      writeOnboardingDraft(null);
      setSession({ token: res.token, student: res.student });
      setProfile(res.student.profile);
      setApplications(res.applications);
      appendLog(
        1,
        'success',
        `Saved Step 1 & Created Your Account`,
        `Your account for ${res.student.fullName} is ready, and Step 1 will stay saved even if you refresh the page.`
      );
      return { syncedToAccount: true };
    }

    setProfile(profileToSave);
    writeOnboardingDraft(profileToSave);
    appendLog(
      1,
      'success',
      `Saved Step ${stepNum} Progress`,
      `Saved Step ${stepNum} on this device so you don't lose what you typed.`
    );
    return { syncedToAccount: false };
  };

  const handleRegisterAndMatch = async (password?: string) => {
    setIsRunningAgent(true);
    setAuthError(null);
    try {
      const completedProfile: StudentProfile = {
        ...profile,
        onboardingCompletedSteps: [1, 2, 3],
      };
      let activeProfile = completedProfile;
      if (session) {
        await saveStudentProfileRemote(session.token, completedProfile, gapData);
        setProfile(completedProfile);
        setSession({
          ...session,
          student: {
            ...session.student,
            fullName: completedProfile.fullName,
            profile: completedProfile,
            gapData,
          },
        });
        writeOnboardingDraft(null);
      } else {
        const res = await registerStudent({
          email: completedProfile.email,
          password: password || '',
          profile: completedProfile,
          gapData,
        });
        writeStoredToken(res.token);
        writeOnboardingDraft(null);
        setSession({ token: res.token, student: res.student });
        setProfile(res.student.profile);
        setApplications(res.applications);
        activeProfile = res.student.profile;
        appendLog(
          1,
          'success',
          `Created Account for ${res.student.fullName}`,
          'Saved your personal details, marks, and 5 documents so you can reuse them for every scholarship.'
        );
      }

      await runMatchingForProfile(activeProfile);
      navigate('/recommendations');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to save registration.');
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleOpenRecommendations = async () => {
    if (!batchResult && profile.fullName) {
      await runMatchingForProfile(profile);
    }
    navigate('/recommendations');
  };

  const handleToggleSelectScholarship = (id: string) => {
    setSelectedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      const sch = scholarships.find((s) => s.id === id);
      appendLog(
        2,
        'adaptation',
        `Updated Your Scholarship List (${next.length} chosen)`,
        `${exists ? 'Removed' : 'Added'} "${sch?.name || id}".`
      );
      return next;
    });
  };

  const handleProceedToGaps = () => {
    const selected = scholarships.filter((s) => selectedIds.includes(s.id));
    appendLog(
      3,
      'tool_call',
      `Checked Extra Details Needed for ${selected.length} Scholarship(s)`,
      'Reused your saved profile and documents. Now only asking once for any extra bank, fee, or short-answer details.'
    );
    setGapsStep('collect');
    navigate('/gaps');
  };

  const handleDraftEssayWithAI = async (scholarship: Scholarship, req: GapRequirement) => {
    const key = `${scholarship.id}::${req.id}`;
    appendLog(
      3,
      'tool_call',
      `Writing Draft Answer for ${scholarship.name}`,
      `Preparing a draft for "${req.label}" using ${profile.fullName}'s ${profile.branchStream} details.`
    );
    const drafted = await draftSopAnswer(profile, scholarship, req);
    setGapData((prev) => ({
      ...prev,
      shortAnswers: {
        ...prev.shortAnswers,
        [key]: {
          scholarshipId: scholarship.id,
          requirementId: req.id,
          prompt: req.label,
          answer: drafted.answer,
          aiDrafted: true,
          aiSource: drafted.source,
        },
      },
    }));
    appendLog(
      3,
      'success',
      `Draft Answer Ready`,
      `Created an editable draft for "${req.label}". Please read and adjust it if needed.`
    );
  };

  const handleDraftAllEssaysWithAI = async () => {
    const selected = scholarships.filter((s) => selectedIds.includes(s.id));
    for (const sch of selected) {
      for (const req of sch.gapRequirements) {
        if (req.kind === 'shortAnswer') {
          await handleDraftEssayWithAI(sch, req);
        }
      }
    }
  };

  const handleRunAutonomousPrepare = async () => {
    const selected = scholarships.filter((s) => selectedIds.includes(s.id));
    if (selected.length === 0) return;

    setIsRunningAgent(true);
    setBatchProgress({
      completed: 0,
      total: selected.length,
      label: 'Preparing Your Application Forms',
    });

    appendLog(
      4,
      'plan',
      `Preparing ${selected.length} Application Form(s)`,
      'Filling your saved details and documents into each scholarship form and checking for common mistakes.'
    );

    const results: PreparedApplication[] = [];
    for (let i = 0; i < selected.length; i++) {
      const sch = selected[i];
      await new Promise((r) => setTimeout(r, 150));
      const prepared = await prepareSandboxApplication(profile, sch, gapData);
      results.push(prepared);

      appendLog(
        4,
        'tool_call',
        `Form Ready: ${sch.name}`,
        `Filled ${Object.keys(prepared.mappedPayload).length} form answers and attached ${prepared.attachedDocs.length} document(s).`
      );

      for (const rec of prepared.autonomousRecoveries) {
        appendLog(
          4,
          'error_recovery',
          `Auto-Fixed a Detail for ${sch.name}`,
          `Updated "${rec.beforeValue}" to "${rec.afterValue}". ${rec.resolutionNote}`
        );
      }

      setBatchProgress({
        completed: i + 1,
        total: selected.length,
        label: 'Preparing Your Application Forms',
      });
    }

    setPreparedApps(results);
    appendLog(
      4,
      'approval_gate',
      `Waiting for Your Approval (${results.length} Ready)`,
      'Please check your filled forms, tick the confirmation box, and click Submit when ready.'
    );
    setIsRunningAgent(false);
  };

  const handleToggleDeclaration = (scholarshipId: string, accepted: boolean) => {
    setPreparedApps((prev) =>
      prev.map((app) =>
        app.scholarshipId === scholarshipId
          ? { ...app, declarationAccepted: accepted, humanApproved: accepted }
          : app
      )
    );
  };

  const persistSubmittedRecords = async (submittedList: PreparedApplication[]) => {
    if (submittedList.length === 0) return;
    const payload = submittedList
      .map((submitted) => {
        const sch = scholarships.find((s) => s.id === submitted.scholarshipId);
        if (!sch) return null;
        const initialTracking = getInitialApplicationTrackingState(sch);
        return {
          scholarshipId: sch.id,
          scholarshipName: sch.name,
          provider: sch.provider,
          awardAmountINR: sch.awardAmountINR,
          awardLabel: sch.awardLabel,
          trackingId: submitted.trackingId || 'EB-2026-00000',
          status: initialTracking.status,
          pipelineStage: initialTracking.pipelineStage,
          activeRoundNumber: 1,
          interviewWindowLabel: initialTracking.interviewWindowLabel,
          nextRenewalDate: null,
          mappedPayload: submitted.mappedPayload,
          attachedDocs: submitted.attachedDocs,
          agentLogs: [
            {
              timestamp: submitted.submittedAt || new Date().toISOString(),
              title: `Submitted ${sch.name}`,
              detail: `Approved by student. Confirmation Tracking ID: ${submitted.trackingId}. Status set to Submitted (official portal progress not verified automatically).`,
            },
          ],
          renewal: null,
          submittedAt: submitted.submittedAt || new Date().toISOString(),
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (payload.length === 0) return;

    if (session) {
      await saveStudentProfileRemote(session.token, profile, gapData).catch(() => {});
      const saved = await persistStudentApplications(session.token, payload);
      setApplications(saved);
    } else {
      const now = new Date().toISOString();
      setApplications((prev) => {
        const map = new Map(prev.map((a) => [a.scholarshipId, a]));
        for (const item of payload) {
          map.set(item.scholarshipId, {
            id: `local-${item.scholarshipId}`,
            ...item,
            updatedAt: now,
          });
        }
        return Array.from(map.values());
      });
    }
  };

  const handleApproveAndSubmitOne = async (scholarshipId: string) => {
    const target = preparedApps.find((a) => a.scholarshipId === scholarshipId);
    if (!target) return;
    setIsRunningAgent(true);
    try {
      const submitted = await submitSandboxApplication({
        ...target,
        humanApproved: true,
      });
      setPreparedApps((prev) =>
        prev.map((a) => (a.scholarshipId === scholarshipId ? submitted : a))
      );
      await persistSubmittedRecords([submitted]);
      appendLog(
        4,
        'success',
        `Submitted: ${submitted.scholarshipName}`,
        `Submitted with your permission. Your Tracking ID is ${submitted.trackingId}.`
      );
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleApproveAndSubmitAll = async () => {
    const awaiting = preparedApps.filter(
      (a) => a.status === 'awaiting_approval' && a.declarationAccepted
    );
    if (awaiting.length === 0) return;
    setIsRunningAgent(true);
    try {
      const submittedBatch: PreparedApplication[] = [];
      for (const item of awaiting) {
        const submitted = await submitSandboxApplication({
          ...item,
          humanApproved: true,
        });
        submittedBatch.push(submitted);
        appendLog(
          4,
          'success',
          `Submitted: ${submitted.scholarshipName}`,
          `Submitted with your permission. Your Tracking ID is ${submitted.trackingId}.`
        );
      }
      setPreparedApps((prev) =>
        prev.map(
          (a) => submittedBatch.find((s) => s.scholarshipId === a.scholarshipId) || a
        )
      );
      await persistSubmittedRecords(submittedBatch);
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleUpdateApplicationStatus = async (
    applicationId: string,
    nextStatus: DashboardApplicationStatus
  ) => {
    const target = applications.find((a) => a.id === applicationId);
    if (!target) return;
    const sch = scholarships.find((s) => s.id === target.scholarshipId);

    const validation = validateStatusTransition(
      target.scholarshipId,
      nextStatus,
      target.status,
      sch?.interviewRounds
    );
    if (!validation.ok) {
      appendLog(
        5,
        'constraint_check',
        `Could Not Change Status for ${target.scholarshipName}`,
        validation.error
      );
      return;
    }

    const nextPipeline = statusToPipelineStage(nextStatus);
    const nextWindow = defaultLabelForStatus(nextStatus, validation.processConfig);

    const leavingAwarded = target.status === 'Awarded' && nextStatus !== 'Awarded';
    const logEntry = {
      timestamp: new Date().toISOString(),
      title: leavingAwarded
        ? `Undid Award Confirmation → ${nextStatus}`
        : `Updated Status to ${nextStatus}`,
      detail:
        nextStatus === 'Awarded'
          ? 'You marked that you won this scholarship (EduBridge has not checked this with the provider). You can now turn on renewal reminders if this scholarship renews yearly.'
          : nextStatus === 'Interview Scheduled'
            ? 'You marked that you reached the interview stage. Practice videos, notes, and quiz questions are now unlocked in your dashboard.'
            : leavingAwarded
              ? 'Removed the Awarded mark and turned off any renewal reminders for this scholarship.'
              : nextWindow,
    };

    if (session) {
      const updated = await patchStudentApplication(session.token, applicationId, {
        status: nextStatus,
        pipelineStage: nextPipeline,
        interviewWindowLabel: nextWindow,
        ...(leavingAwarded ? { renewal: null, nextRenewalDate: null } : {}),
        appendLog: logEntry,
      });
      setApplications((prev) => prev.map((a) => (a.id === applicationId ? updated : a)));
    } else {
      setApplications((prev) =>
        prev.map((a) =>
          a.id === applicationId
            ? {
                ...a,
                status: nextStatus,
                pipelineStage: nextPipeline,
                interviewWindowLabel: nextWindow,
                ...(leavingAwarded ? { renewal: null, nextRenewalDate: null } : {}),
                agentLogs: [...a.agentLogs, logEntry],
              }
            : a
        )
      );
    }

    appendLog(
      nextStatus === 'Awarded' ? 6 : 5,
      leavingAwarded ? 'adaptation' : 'success',
      `${target.scholarshipName}: ${nextStatus}`,
      logEntry.detail
    );
  };

  const handleArmRenewal = async (applicationId: string) => {
    const target = applications.find((a) => a.id === applicationId);
    if (!target || target.status !== 'Awarded') return;
    const sch = scholarships.find((s) => s.id === target.scholarshipId);
    if (!sch || !sch.renewalPolicy.renewable) return;

    const nextRenewal = target.renewal ?? createInitialRenewalRecord(profile, sch);
    const nextRenewalDate = target.nextRenewalDate || '2027-08-15';
    const nextWindow = `Student-Confirmed Award — Year-2 Renewal Tracker Armed (${nextRenewalDate})`;
    const logEntry = {
      timestamp: new Date().toISOString(),
      title: 'Turned On Next-Year Renewal Reminders',
      detail: `Set up your renewal reminders and document checklist for ${nextRenewalDate}. Remember to still apply for renewal on the official website.`,
    };

    if (session) {
      const updated = await patchStudentApplication(session.token, applicationId, {
        nextRenewalDate,
        renewal: nextRenewal,
        interviewWindowLabel: nextWindow,
        appendLog: logEntry,
      });
      setApplications((prev) => prev.map((a) => (a.id === applicationId ? updated : a)));
    } else {
      setApplications((prev) =>
        prev.map((a) =>
          a.id === applicationId
            ? {
                ...a,
                nextRenewalDate,
                renewal: nextRenewal,
                interviewWindowLabel: nextWindow,
                agentLogs: [...a.agentLogs, logEntry],
              }
            : a
        )
      );
    }

    appendLog(
      6,
      'success',
      `Turned On Renewal Reminders: ${target.scholarshipName}`,
      logEntry.detail
    );
  };

  const handleDisarmRenewal = async (applicationId: string) => {
    const target = applications.find((a) => a.id === applicationId);
    if (!target || !target.renewal) return;

    const nextWindow = 'Student-confirmed Award — not independently verified with provider';
    const logEntry = {
      timestamp: new Date().toISOString(),
      title: 'Turned Off Renewal Reminders',
      detail: 'Turned off next-year renewal reminders and cleared the renewal checklist for this scholarship.',
    };

    if (session) {
      const updated = await patchStudentApplication(session.token, applicationId, {
        nextRenewalDate: null,
        renewal: null,
        interviewWindowLabel: nextWindow,
        appendLog: logEntry,
      });
      setApplications((prev) => prev.map((a) => (a.id === applicationId ? updated : a)));
    } else {
      setApplications((prev) =>
        prev.map((a) =>
          a.id === applicationId
            ? {
                ...a,
                nextRenewalDate: null,
                renewal: null,
                interviewWindowLabel: nextWindow,
                agentLogs: [...a.agentLogs, logEntry],
              }
            : a
        )
      );
    }

    appendLog(
      6,
      'adaptation',
      `Turned Off Renewal Reminders: ${target.scholarshipName}`,
      logEntry.detail
    );
  };

  const applyRenewalPatch = async (
    applicationId: string,
    computeNext: (rec: RenewalRecord, sch: Scholarship) => RenewalRecord,
    logTitle: string,
    logDetail: string
  ) => {
    const target = applications.find((a) => a.id === applicationId);
    if (!target || !target.renewal) return;
    const sch = scholarships.find((s) => s.id === target.scholarshipId);
    if (!sch) return;

    const updatedRenewal = computeNext(target.renewal, sch);
    const logEntry = {
      timestamp: new Date().toISOString(),
      title: logTitle,
      detail: logDetail,
    };

    if (session) {
      const updated = await patchStudentApplication(session.token, applicationId, {
        renewal: updatedRenewal,
        appendLog: logEntry,
      });
      setApplications((prev) => prev.map((a) => (a.id === applicationId ? updated : a)));
    } else {
      setApplications((prev) =>
        prev.map((a) =>
          a.id === applicationId
            ? { ...a, renewal: updatedRenewal, agentLogs: [...a.agentLogs, logEntry] }
            : a
        )
      );
    }

    appendLog(6, 'plan', logTitle, logDetail);
  };

  const handleAdvanceRenewalTimeline = async (applicationId: string) => {
    await applyRenewalPatch(
      applicationId,
      (rec, sch) => {
        const order: RenewalRecord['timelineMonth'][] = [0, 9, 11, 12];
        const idx = order.indexOf(rec.timelineMonth);
        const nextMonth = order[Math.min(order.length - 1, idx + 1)];
        return evaluateRenewalRecord({ ...rec, timelineMonth: nextMonth }, sch);
      },
      'Checked Next-Year Renewal Reminder Stage',
      'Moved forward on the renewal timeline and checked whether your marks, income, and documents still qualify.'
    );
  };

  const handleUpdateRenewalFields = async (
    applicationId: string,
    patch: Partial<
      Pick<RenewalRecord, 'latestCGPA' | 'backlogsCount' | 'updatedIncomeLPA' | 'promotedToYear'>
    >
  ) => {
    await applyRenewalPatch(
      applicationId,
      (rec, sch) => evaluateRenewalRecord({ ...rec, ...patch }, sch),
      'Updated Renewal Marks & Income Details',
      'Rechecked whether you still meet next year’s scholarship rules.'
    );
  };

  const handleToggleRenewalDoc = async (
    applicationId: string,
    docKey: keyof RenewalRecord['docsUploaded']
  ) => {
    await applyRenewalPatch(
      applicationId,
      (rec, sch) =>
        evaluateRenewalRecord(
          {
            ...rec,
            docsUploaded: {
              ...rec.docsUploaded,
              [docKey]: !rec.docsUploaded[docKey],
            },
          },
          sch
        ),
      'Updated Renewal Document Checklist',
      'Updated your checklist of documents needed to keep the scholarship next year.'
    );
  };

  const handleSubmitRenewal = async (applicationId: string) => {
    await applyRenewalPatch(
      applicationId,
      (rec) => ({
        ...rec,
        renewalSubmitted: true,
        renewalTrackingId: `EB-REN-2027-${rec.scholarshipId.slice(0, 4).toUpperCase()}`,
      }),
      'Saved Year-2 Renewal Application',
      'Completed your next-year renewal checklist in EduBridge.'
    );
  };

  const selectedScholarships = scholarships.filter((s) =>
    selectedIds.includes(s.id)
  );

  const isApplicationFunnel =
    route === '/onboarding' || route === '/recommendations' || route === '/gaps';

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-[#1D4ED8] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Clean 3-Zone Portal Top Navigation */}
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap rounded-lg py-1 pr-1.5 font-display text-xl font-bold tracking-tight text-[#0F2744] transition hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
          >
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#0F2744] text-blue-200 shadow-xs"
              aria-hidden="true"
            >
              <GraduationCap className="h-4 w-4" />
            </span>
            <span>EduBridge</span>
          </button>

          {/* Zone 2: Navigation Links */}
          <nav
            aria-label="Primary portal navigation"
            className="flex items-center gap-6 overflow-x-auto"
          >
            <button
              type="button"
              onClick={() => navigate('/')}
              aria-current={route === '/' ? 'page' : undefined}
              className={`whitespace-nowrap border-b-2 py-5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-inset ${
                route === '/'
                  ? 'border-[#1D4ED8] font-semibold text-[#0F2744]'
                  : 'border-transparent text-slate-600 hover:text-[#0F2744]'
              }`}
            >
              Browse Scholarships
            </button>

            <button
              type="button"
              onClick={() => navigate('/dashboard')}
              aria-current={route === '/dashboard' ? 'page' : undefined}
              className={`whitespace-nowrap border-b-2 py-5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-inset ${
                route === '/dashboard'
                  ? 'border-[#1D4ED8] font-semibold text-[#0F2744]'
                  : 'border-transparent text-slate-600 hover:text-[#0F2744]'
              }`}
            >
              My Dashboard
            </button>

            <button
              type="button"
              onClick={() => setShowLogDrawer(true)}
              className="inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 border-transparent py-5 text-sm font-medium text-slate-600 transition hover:text-[#0F2744] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-inset"
            >
              <Activity className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              Activity History
              {logs.length > 0 && (
                <span className="font-mono text-xs font-semibold text-[#1D4ED8] tabular-nums">
                  ({logs.length})
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate('/catalog')}
              aria-current={route === '/catalog' ? 'page' : undefined}
              className={`hidden whitespace-nowrap border-b-2 py-5 text-sm font-medium transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-inset sm:inline-block ${
                route === '/catalog'
                  ? 'border-[#1D4ED8] font-semibold text-[#0F2744]'
                  : 'border-transparent text-slate-600 hover:text-[#0F2744]'
              }`}
            >
              Official Catalog
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            {session ? (
              <button
                type="button"
                onClick={() => void handleLogout()}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F2744] transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Logout ({session.student.fullName.split(' ')[0]})
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F2744] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#173761] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8] focus-visible:ring-offset-2"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                Student Login
              </button>
            )}
          </div>
        </div>

        {/* Sub-bar visible only during the 3-step application funnel */}
        {isApplicationFunnel && (
          <div className="border-t border-slate-100 bg-slate-50">
            <nav
              aria-label="Application funnel steps"
              className="mx-auto flex max-w-7xl items-center gap-6 overflow-x-auto px-4 py-2 text-xs sm:px-6"
            >
              <button
                type="button"
                onClick={() => navigate('/onboarding')}
                className={`whitespace-nowrap font-semibold ${
                  route === '/onboarding'
                    ? 'text-[#1D4ED8]'
                    : 'text-slate-600 hover:text-[#0F2744]'
                }`}
              >
                1. Student Onboarding
              </button>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => void handleOpenRecommendations()}
                className={`whitespace-nowrap font-semibold ${
                  route === '/recommendations'
                    ? 'text-[#1D4ED8]'
                    : 'text-slate-600 hover:text-[#0F2744]'
                }`}
              >
                2. Eligible Recommendations
              </button>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => navigate('/gaps')}
                className={`whitespace-nowrap font-semibold ${
                  route === '/gaps'
                    ? 'text-[#1D4ED8]'
                    : 'text-slate-600 hover:text-[#0F2744]'
                }`}
              >
                3. Gap Collector &amp; Auto-Apply
              </button>
            </nav>
          </div>
        )}
      </header>

      {/* Main Content */}
      <main id="main-workspace" className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {route === '/' && (
          <Page1LandingDirectory
            scholarships={scholarships}
            session={session}
            onNavigateRegister={() => navigate('/onboarding')}
            onNavigateLogin={() => navigate('/dashboard')}
            onDemoQuickLogin={handleDemoQuickLogin}
            onNavigateRecommendations={() => void handleOpenRecommendations()}
            isBusy={isRunningAgent}
          />
        )}

        {route === '/onboarding' && (
          <Stage1Onboarding
            profile={profile}
            session={session}
            onChangeProfile={handleProfileChange}
            onLoadSample={handleLoadSample}
            onDemoQuickLogin={handleDemoQuickLogin}
            onSaveStep={handleSaveOnboardingStep}
            onRegisterAndMatch={handleRegisterAndMatch}
            isMatching={isRunningAgent}
            authError={authError}
          />
        )}

        {route === '/recommendations' && (
          <Stage2Matching
            batchResult={batchResult}
            selectedIds={selectedIds}
            onToggleSelect={handleToggleSelectScholarship}
            onSelectAllEligible={(eligibleIds) => {
              setSelectedIds(eligibleIds);
              appendLog(
                2,
                'adaptation',
                `Selected All ${eligibleIds.length} Matching Scholarships`,
                'Added every scholarship you qualify for to your application list.'
              );
            }}
            onResetToAgentRecommendation={() => {
              if (batchResult) {
                setSelectedIds(batchResult.recommendedIds);
                appendLog(
                  2,
                  'adaptation',
                  'Picked Best-Fit Scholarships Again',
                  `Reset your list to the ${batchResult.recommendedIds.length} best matching scholarship(s) without rule conflicts.`
                );
              }
            }}
            onProceedToGaps={handleProceedToGaps}
            onBackToOnboarding={() => navigate('/onboarding')}
          />
        )}

        {route === '/gaps' && (
          gapsStep === 'collect' ? (
            <Stage3GapCollector
              profile={profile}
              selectedScholarships={selectedScholarships}
              gapData={gapData}
              onChangeGapData={setGapData}
              onDraftEssayWithAI={handleDraftEssayWithAI}
              onDraftAllEssaysWithAI={handleDraftAllEssaysWithAI}
              onProceedToExecution={() => setGapsStep('execute')}
              onBackToRecommendations={() => navigate('/recommendations')}
            />
          ) : (
            <Stage4AutoApply
              preparedApps={preparedApps}
              isExecuting={isRunningAgent}
              onRunAutonomousPrepare={handleRunAutonomousPrepare}
              onToggleDeclaration={handleToggleDeclaration}
              onApproveAndSubmitOne={handleApproveAndSubmitOne}
              onApproveAndSubmitAll={handleApproveAndSubmitAll}
              onBackToGaps={() => setGapsStep('collect')}
              onProceedToDashboard={() => navigate('/dashboard')}
            />
          )
        )}

        {route === '/dashboard' && (
          <Page5StudentDashboard
            session={session}
            profile={profile}
            gapData={gapData}
            scholarships={scholarships}
            applications={applications}
            onLoginStudent={handleLoginStudent}
            onDemoQuickLogin={handleDemoQuickLogin}
            onNavigateRegister={() => navigate('/onboarding')}
            onNavigateRecommendations={() => void handleOpenRecommendations()}
            onUpdateApplicationStatus={handleUpdateApplicationStatus}
            onArmRenewal={handleArmRenewal}
            onDisarmRenewal={handleDisarmRenewal}
            onAdvanceRenewalTimeline={handleAdvanceRenewalTimeline}
            onUpdateRenewalFields={handleUpdateRenewalFields}
            onToggleRenewalDoc={handleToggleRenewalDoc}
            onSubmitRenewal={handleSubmitRenewal}
            isBusy={isRunningAgent}
            authError={authError}
          />
        )}

        {route === '/catalog' && (
          <OfficialCatalogPanel
            profile={profile}
            onCatalogUpdated={() => {
              fetchScholarshipsCatalog()
                .then((list) => setScholarships(list))
                .catch(() => {});
            }}
          />
        )}
      </main>

      {/* Slide-Over Agent Activity Log Drawer */}
      {showLogDrawer && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Activity History Drawer"
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowLogDrawer(false);
          }}
        >
          <div className="h-full w-full max-w-md border-l border-slate-200 bg-white shadow-2xl">
            <AgentActivityLog
              logs={logs}
              isRunning={isRunningAgent}
              batchProgress={batchProgress}
              onClose={() => setShowLogDrawer(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
