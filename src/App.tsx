import React, { useEffect, useState } from 'react';
import {
  Bot,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  Database,
  FileSearch,
  Layers,
  Mic,
  RotateCcw,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type {
  AgentLogEntry,
  AgentLogType,
  ApplicationTrackRecord,
  BatchSelectionResult,
  CollectedGapData,
  GapRequirement,
  PreparedApplication,
  RenewalRecord,
  Scholarship,
  StudentProfile,
  WorkflowStage,
} from './types/edubridge';
import { EMPTY_PROFILE, SAMPLE_PROFILES } from './data/sampleProfiles';
import { createInitialGapData } from './core/gapEngine';
import { createInitialRenewalRecord, evaluateRenewalRecord } from './core/renewalEngine';
import {
  draftSopAnswer,
  fetchHealthStatus,
  fetchScholarshipsCatalog,
  prepareSandboxApplication,
  runMatchingAgent,
  submitSandboxApplication,
} from './lib/apiClient';
import { AgentActivityLog } from './components/AgentActivityLog';
import { Stage1Onboarding } from './components/Stage1Onboarding';
import { Stage2Matching } from './components/Stage2Matching';
import { Stage3GapCollector } from './components/Stage3GapCollector';
import { Stage4AutoApply } from './components/Stage4AutoApply';
import { Stage5InterviewHub } from './components/Stage5InterviewHub';
import { Stage6RenewalTracker } from './components/Stage6RenewalTracker';
import { OfficialCatalogPanel } from './components/OfficialCatalogPanel';

const WORKFLOW_STEPS: Array<{
  stage: WorkflowStage;
  shortTitle: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { stage: 1, shortTitle: '1. Single Profile', Icon: UserCheck },
  { stage: 2, shortTitle: '2. Auto-Match', Icon: Layers },
  { stage: 3, shortTitle: '3. Gap Collector', Icon: FileSearch },
  { stage: 4, shortTitle: '4. Auto-Apply Gate', Icon: ClipboardCheck },
  { stage: 5, shortTitle: '5. Interview Hub', Icon: Mic },
  { stage: 6, shortTitle: '6. Renewal', Icon: CalendarClock },
];

export function App() {
  const [stage, setStage] = useState<WorkflowStage>(1);
  const [profile, setProfile] = useState<StudentProfile>(SAMPLE_PROFILES[0].profile);
  const [batchResult, setBatchResult] = useState<BatchSelectionResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [gapData, setGapData] = useState<CollectedGapData>(() =>
    createInitialGapData(SAMPLE_PROFILES[0].profile)
  );
  const [preparedApps, setPreparedApps] = useState<PreparedApplication[]>([]);
  const [trackRecords, setTrackRecords] = useState<ApplicationTrackRecord[]>([]);
  const [renewals, setRenewals] = useState<RenewalRecord[]>([]);

  const [logs, setLogs] = useState<AgentLogEntry[]>([]);
  const [isRunningAgent, setIsRunningAgent] = useState(false);
  const [batchProgress, setBatchProgress] = useState<{
    completed: number;
    total: number;
    label: string;
  } | null>(null);
  const [geminiConfigured, setGeminiConfigured] = useState(false);
  const [showOfficialCatalog, setShowOfficialCatalog] = useState(false);
  const [scholarships, setScholarships] = useState<Scholarship[]>([]);

  useEffect(() => {
    fetchHealthStatus().then((h) => setGeminiConfigured(h.geminiConfigured));
    fetchScholarshipsCatalog()
      .then((list) => setScholarships(list))
      .catch(() => {});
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

  const handleLoadSample = (presetId: string) => {
    const found = SAMPLE_PROFILES.find((p) => p.id === presetId);
    if (!found) return;
    setProfile(found.profile);
    setGapData(createInitialGapData(found.profile));
    setBatchResult(null);
    setSelectedIds([]);
    setPreparedApps([]);
    setTrackRecords([]);
    setRenewals([]);
    setStage(1);
    appendLog(
      1,
      'plan',
      `Loaded Sample Profile: ${found.profile.fullName}`,
      `${found.tagline}. Core vault pre-verified with 5 documents.`,
      'load_student_profile'
    );
  };

  const handleResetAll = () => {
    setProfile(EMPTY_PROFILE);
    setGapData(createInitialGapData());
    setBatchResult(null);
    setSelectedIds([]);
    setPreparedApps([]);
    setTrackRecords([]);
    setRenewals([]);
    setLogs([]);
    setBatchProgress(null);
    setStage(1);
  };

  const handleRunMatching = async () => {
    setIsRunningAgent(true);
    appendLog(
      2,
      'plan',
      'Querying SQLite Official Catalog & Portfolio Optimization',
      `Evaluating verified open scholarships in SQLite against ${profile.fullName}'s Stage 1 profile (${profile.scoreValue} ${profile.scoreType}, ${profile.category}, ₹${profile.annualFamilyIncomeLPA} LPA).`,
      'analyze_profile'
    );

    try {
      const result = await runMatchingAgent(profile);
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
        'tool_call',
        `Evaluated ${result.matches.length} Verified Scholarships from SQLite`,
        result.agentStrategySummary,
        'select_optimal_batch'
      );
      setStage(2);
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleToggleSelectScholarship = (id: string) => {
    setSelectedIds((prev) => {
      const exists = prev.includes(id);
      const next = exists ? prev.filter((x) => x !== id) : [...prev, id];
      const sch = scholarships.find((s) => s.id === id);
      appendLog(
        2,
        'adaptation',
        `Agent Adapted Batch Selection (${next.length} Active)`,
        `${exists ? 'Removed' : 'Added'} "${sch?.name || id}" per student preference. Recalculating Stage 3 gap delta.`,
        'recompute_batch_delta'
      );
      return next;
    });
  };

  const handleProceedToGaps = () => {
    const selected = scholarships.filter((s) => selectedIds.includes(s.id));
    appendLog(
      3,
      'tool_call',
      `Deduplicating Requirements Across ${selected.length} Scholarships`,
      'Reusing Stage 1 Personal, Academic & 5 Core Docs. Surfacing only shared DBT banking, fees, extra docs, and tailored SOP prompts.',
      'analyze_scholarship_gaps'
    );
    setStage(3);
  };

  const handleDraftEssayWithAI = async (scholarship: Scholarship, req: GapRequirement) => {
    const key = `${scholarship.id}::${req.id}`;
    appendLog(
      3,
      'tool_call',
      `Drafting Grounded SOP for ${scholarship.name}`,
      `Synthesizing "${req.label}" grounded in ${profile.fullName}'s ${profile.branchStream} profile.`,
      'draft_sop_with_gemini'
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
      `Draft Ready (${drafted.source === 'gemini' ? 'Gemini API' : 'Grounded Engine'})`,
      `Populated editable response for "${req.label}".`,
      'draft_sop_with_gemini'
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
      label: 'Preparing Sandboxed Portal Applications',
    });

    appendLog(
      4,
      'plan',
      `Starting Autonomous Batch Preparation (${selected.length} Portals)`,
      'Mapping Stage 1 + Stage 3 data, attaching documents, and running Sandboxed Portal pre-flight validators.',
      'plan_portal_batch'
    );

    const results: PreparedApplication[] = [];
    for (let i = 0; i < selected.length; i++) {
      const sch = selected[i];
      await new Promise((r) => setTimeout(r, 220));
      const prepared = await prepareSandboxApplication(profile, sch, gapData);
      results.push(prepared);

      appendLog(
        4,
        'tool_call',
        `Mapped & Validated: ${sch.name}`,
        `Mapped ${Object.keys(prepared.mappedPayload).length} fields & ${prepared.attachedDocs.length} documents on ${prepared.portalUrl}.`,
        'map_portal_fields'
      );

      for (const rec of prepared.autonomousRecoveries) {
        appendLog(
          4,
          'error_recovery',
          `Auto-Recovered ${rec.issueCode} on ${sch.name}`,
          `Changed "${rec.beforeValue}" -> "${rec.afterValue}". ${rec.resolutionNote}`,
          'recover_validation_error'
        );
      }

      setBatchProgress({
        completed: i + 1,
        total: selected.length,
        label: 'Preparing Sandboxed Portal Applications',
      });
    }

    setPreparedApps(results);
    appendLog(
      4,
      'approval_gate',
      `Paused at Human Approval Gate (${results.length} Ready)`,
      'Student must verify declarations and explicitly approve final submission for each application.',
      'request_human_approval'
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

  const registerSubmittedTracking = (submitted: PreparedApplication) => {
    const sch = scholarships.find((s) => s.id === submitted.scholarshipId);
    if (!sch) return;
    const hasInterviews = sch.interviewRounds.length > 0;
    const initialStage = hasInterviews ? 'Round 1 Interview' : 'Submitted';
    setTrackRecords((prev) => {
      const filtered = prev.filter((r) => r.scholarshipId !== sch.id);
      return [
        ...filtered,
        {
          scholarshipId: sch.id,
          scholarshipName: sch.name,
          provider: sch.provider,
          awardAmountINR: sch.awardAmountINR,
          trackingId: submitted.trackingId || 'EB-2026-00000',
          submittedAt: submitted.submittedAt || new Date().toISOString(),
          currentStage: initialStage,
          activeRoundNumber: 1,
          interviewWindowLabel: hasInterviews
            ? `${sch.interviewRounds.length} Interview Round(s) Required`
            : 'Direct Document Verification',
        },
      ];
    });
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
      registerSubmittedTracking(submitted);
      appendLog(
        4,
        'success',
        `Submitted ${submitted.scholarshipName}`,
        `Approved by student. Confirmation Tracking ID: ${submitted.trackingId}.`,
        'submit_portal_application'
      );
    } finally {
      setIsRunningAgent(false);
    }
  };

  const handleApproveAndSubmitAll = async () => {
    const awaiting = preparedApps.filter(
      (a) => a.status === 'awaiting_approval' && a.declarationAccepted
    );
    for (const item of awaiting) {
      await handleApproveAndSubmitOne(item.scholarshipId);
    }
  };

  const handleAdvanceApplicationStage = (scholarshipId: string) => {
    const sch = scholarships.find((s) => s.id === scholarshipId);
    setTrackRecords((prev) =>
      prev.map((rec) => {
        if (rec.scholarshipId !== scholarshipId) return rec;
        const maxRounds = sch?.interviewRounds.length || 1;
        if (rec.currentStage === 'Submitted') {
          return { ...rec, currentStage: 'Screening Cleared', activeRoundNumber: 1 };
        }
        if (rec.currentStage === 'Screening Cleared') {
          return { ...rec, currentStage: 'Round 1 Interview', activeRoundNumber: 1 };
        }
        if (rec.currentStage === 'Round 1 Interview' && maxRounds >= 2) {
          return { ...rec, currentStage: 'Round 2 Panel', activeRoundNumber: 2 };
        }
        return { ...rec, currentStage: 'Awarded' };
      })
    );
    appendLog(
      5,
      'adaptation',
      `Updated Evaluation Pipeline: ${sch?.name || scholarshipId}`,
      'Synced latest round status and refreshed Interview Prep Co-Pilot context.',
      'sync_interview_stage'
    );
  };

  const handleMarkAwardedAndOpenRenewal = (scholarshipId: string) => {
    const sch = scholarships.find((s) => s.id === scholarshipId);
    if (!sch) return;
    setTrackRecords((prev) =>
      prev.map((rec) =>
        rec.scholarshipId === scholarshipId ? { ...rec, currentStage: 'Awarded' } : rec
      )
    );
    setRenewals((prev) => {
      if (prev.some((r) => r.scholarshipId === scholarshipId)) return prev;
      return [...prev, createInitialRenewalRecord(profile, sch)];
    });
    appendLog(
      6,
      'success',
      `Award Confirmed — Renewal Tracker Armed`,
      `Activated Next-Year Renewal Tracker for ${sch.name} (Min CGPA: ${sch.renewalPolicy.minRenewalCGPA}).`,
      'activate_renewal_tracker'
    );
    setStage(6);
  };

  const handleAdvanceRenewalTimeline = (scholarshipId: string) => {
    const sch = scholarships.find((s) => s.id === scholarshipId);
    if (!sch) return;
    setRenewals((prev) =>
      prev.map((rec) => {
        if (rec.scholarshipId !== scholarshipId) return rec;
        const order: RenewalRecord['timelineMonth'][] = [0, 9, 11, 12];
        const idx = order.indexOf(rec.timelineMonth);
        const nextMonth = order[Math.min(order.length - 1, idx + 1)];
        return evaluateRenewalRecord({ ...rec, timelineMonth: nextMonth }, sch);
      })
    );
    appendLog(
      6,
      'plan',
      `Simulated Timeline Advancement: ${sch.name}`,
      'Triggered proactive next-year renewal window notification and document checklist.',
      'check_renewal_window'
    );
  };

  const handleUpdateRenewalFields = (
    scholarshipId: string,
    patch: Partial<
      Pick<RenewalRecord, 'latestCGPA' | 'backlogsCount' | 'updatedIncomeLPA' | 'promotedToYear'>
    >
  ) => {
    const sch = scholarships.find((s) => s.id === scholarshipId);
    if (!sch) return;
    setRenewals((prev) =>
      prev.map((rec) => {
        if (rec.scholarshipId !== scholarshipId) return rec;
        const updated = evaluateRenewalRecord({ ...rec, ...patch }, sch);
        appendLog(
          6,
          'constraint_check',
          `Re-Evaluated Renewal Eligibility: ${sch.name}`,
          `CGPA: ${updated.latestCGPA}, Backlogs: ${updated.backlogsCount}, Status: ${updated.eligibilityStatus.toUpperCase()}.`,
          'evaluate_renewal_constraints'
        );
        return updated;
      })
    );
  };

  const handleToggleRenewalDoc = (
    scholarshipId: string,
    docKey: keyof RenewalRecord['docsUploaded']
  ) => {
    const sch = scholarships.find((s) => s.id === scholarshipId);
    if (!sch) return;
    setRenewals((prev) =>
      prev.map((rec) => {
        if (rec.scholarshipId !== scholarshipId) return rec;
        const nextDocs = { ...rec.docsUploaded, [docKey]: !rec.docsUploaded[docKey] };
        return evaluateRenewalRecord({ ...rec, docsUploaded: nextDocs }, sch);
      })
    );
  };

  const handleSubmitRenewal = (scholarshipId: string) => {
    const sch = scholarships.find((s) => s.id === scholarshipId);
    setRenewals((prev) =>
      prev.map((rec) => {
        if (rec.scholarshipId !== scholarshipId) return rec;
        return {
          ...rec,
          renewalSubmitted: true,
          renewalTrackingId: `EB-REN-2027-${scholarshipId.slice(0, 4).toUpperCase()}`,
        };
      })
    );
    appendLog(
      6,
      'success',
      `Year-2 Renewal Submitted: ${sch?.name || scholarshipId}`,
      'Next-year scholarship renewal packet verified and queued for nodal disbursement.',
      'submit_renewal_application'
    );
  };

  const selectedScholarships = scholarships.filter((s) =>
    selectedIds.includes(s.id)
  );

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <a
        href="#main-workspace"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main workspace
      </a>

      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-800/90 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-emerald-500 shadow-lg shadow-indigo-500/20">
              <Bot className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold tracking-tight text-white">EduBridge</h1>
                <span className="rounded-full border border-indigo-500/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-indigo-300">
                  PromptWars · Autonomous Systems
                </span>
              </div>
              <p className="text-xs text-slate-400">
                End-to-End Autonomous Scholarship Execution Agent (Profile → Apply → Interview → Renewal)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                geminiConfigured
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-sky-500/40 bg-sky-500/15 text-sky-200'
              }`}
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {geminiConfigured ? 'Gemini API Connected' : 'Grounded AI Engine Active'}
            </span>

            <button
              type="button"
              onClick={() => setShowOfficialCatalog((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition ${
                showOfficialCatalog
                  ? 'border-indigo-400 bg-indigo-600 text-white'
                  : 'border-slate-700 bg-slate-900 text-slate-200 hover:border-indigo-400 hover:text-white'
              }`}
            >
              <Database className="h-3 w-3" aria-hidden="true" />
              {showOfficialCatalog ? 'Back to Workflow' : 'Official SQL Catalog'}
            </button>

            <button
              type="button"
              onClick={handleResetAll}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-300 hover:border-slate-500 hover:text-white"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              Reset
            </button>
          </div>
        </div>

        {/* 6-Stage Stepper */}
        <nav
          aria-label="Scholarship workflow stages"
          className="mx-auto max-w-7xl overflow-x-auto px-4 pb-3 sm:px-6"
        >
          <ol className="flex min-w-max items-center gap-2">
            {WORKFLOW_STEPS.map(({ stage: sNum, shortTitle, Icon }) => {
              const isCurrent = stage === sNum;
              const isCompleted = stage > sNum;
              return (
                <li key={sNum}>
                  <button
                    type="button"
                    aria-current={isCurrent ? 'step' : undefined}
                    onClick={() => setStage(sNum)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      isCurrent
                        ? 'border-indigo-400 bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                        : isCompleted
                          ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-slate-800 bg-slate-900/80 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                    }`}
                  >
                    {isCompleted ? (
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    {shortTitle}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </header>

      {/* Main Split Workspace */}
      <main
        id="main-workspace"
        className="mx-auto grid max-w-7xl gap-6 px-4 py-6 sm:px-6 lg:grid-cols-12"
      >
        <div className="lg:col-span-8">
          {showOfficialCatalog ? (
            <OfficialCatalogPanel
              profile={profile}
              onCatalogUpdated={() => {
                fetchScholarshipsCatalog()
                  .then((list) => setScholarships(list))
                  .catch(() => {});
              }}
            />
          ) : (
            <>
              {stage === 1 && (
            <Stage1Onboarding
              profile={profile}
              onChangeProfile={setProfile}
              onLoadSample={handleLoadSample}
              onProceedToMatching={handleRunMatching}
              isMatching={isRunningAgent}
            />
          )}

          {stage === 2 && (
            <Stage2Matching
              batchResult={batchResult}
              selectedIds={selectedIds}
              onToggleSelect={handleToggleSelectScholarship}
              onSelectAllEligible={(eligibleIds) => {
                setSelectedIds(eligibleIds);
                appendLog(
                  2,
                  'adaptation',
                  `Student Selected All ${eligibleIds.length} Eligible Scholarships`,
                  'Expanded auto-apply queue to include all eligible Private, Government, and Specialized scholarships.',
                  'select_all_eligible'
                );
              }}
              onResetToAgentRecommendation={() => {
                if (batchResult) {
                  setSelectedIds(batchResult.recommendedIds);
                  appendLog(
                    2,
                    'adaptation',
                    'Restored Optimal Agent Portfolio',
                    `Reset selection to ${batchResult.recommendedIds.length} conflict-free optimal scholarships.`,
                    'restore_optimal_batch'
                  );
                }
              }}
              onProceedToGaps={handleProceedToGaps}
            />
          )}

          {stage === 3 && (
            <Stage3GapCollector
              profile={profile}
              selectedScholarships={selectedScholarships}
              gapData={gapData}
              onChangeGapData={setGapData}
              onDraftEssayWithAI={handleDraftEssayWithAI}
              onDraftAllEssaysWithAI={handleDraftAllEssaysWithAI}
              onProceedToExecution={() => setStage(4)}
            />
          )}

          {stage === 4 && (
            <Stage4AutoApply
              preparedApps={preparedApps}
              isExecuting={isRunningAgent}
              onRunAutonomousPrepare={handleRunAutonomousPrepare}
              onToggleDeclaration={handleToggleDeclaration}
              onApproveAndSubmitOne={handleApproveAndSubmitOne}
              onApproveAndSubmitAll={handleApproveAndSubmitAll}
              onProceedToInterviews={() => setStage(5)}
            />
          )}

          {stage === 5 && (
            <Stage5InterviewHub
              profile={profile}
              scholarships={scholarships}
              gapData={gapData}
              trackRecords={trackRecords}
              onAdvanceApplicationStage={handleAdvanceApplicationStage}
              onMarkAwardedAndOpenRenewal={handleMarkAwardedAndOpenRenewal}
            />
          )}

          {stage === 6 && (
            <Stage6RenewalTracker
              renewals={renewals}
              scholarships={scholarships}
              onAdvanceTimeline={handleAdvanceRenewalTimeline}
              onUpdateRenewalFields={handleUpdateRenewalFields}
              onToggleRenewalDoc={handleToggleRenewalDoc}
              onSubmitRenewal={handleSubmitRenewal}
            />
          )}
            </>
          )}
        </div>

        {/* Sticky Live Agent Log */}
        <div className="lg:col-span-4">
          <div className="lg:sticky lg:top-32">
            <AgentActivityLog
              logs={logs}
              isRunning={isRunningAgent}
              batchProgress={batchProgress}
            />
          </div>
        </div>
      </main>
    </div>
  );
}

export default App;
