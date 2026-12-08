import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  Award,
  BellRing,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  PlayCircle,
  Printer,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  ApplicationTrackRecord,
  CollectedGapData,
  InterviewPrepPackage,
  Scholarship,
  StudentProfile,
} from '../types/edubridge';
import { fetchInterviewPrepPackage } from '../lib/apiClient';
import { buildInterviewNotesPdfBlob } from '../core/pdfGenerator';
import { VideoGuidePlayer } from './VideoGuidePlayer';

interface Stage5InterviewHubProps {
  profile: StudentProfile;
  scholarships: Scholarship[];
  gapData: CollectedGapData;
  trackRecords: ApplicationTrackRecord[];
  onAdvanceApplicationStage: (scholarshipId: string) => void;
  onMarkAwardedAndOpenRenewal: (scholarshipId: string) => void;
}

export const Stage5InterviewHub: React.FC<Stage5InterviewHubProps> = ({
  profile,
  scholarships,
  gapData,
  trackRecords,
  onAdvanceApplicationStage,
  onMarkAwardedAndOpenRenewal,
}) => {
  const [selectedSchId, setSelectedSchId] = useState<string>(
    trackRecords[0]?.scholarshipId || ''
  );
  const [activeTab, setActiveTab] = useState<'video' | 'pdf' | 'mcq'>('video');
  const [prepPkg, setPrepPkg] = useState<InterviewPrepPackage | null>(null);
  const [loadingPrep, setLoadingPrep] = useState(false);
  const [mcqAnswers, setMcqAnswers] = useState<Record<string, number>>({});

  useEffect(() => {
    if (!selectedSchId && trackRecords.length > 0) {
      setSelectedSchId(trackRecords[0].scholarshipId);
    }
  }, [trackRecords, selectedSchId]);

  const activeRecord =
    trackRecords.find((r) => r.scholarshipId === selectedSchId) || trackRecords[0];
  const activeScholarship = scholarships.find(
    (s) => s.id === activeRecord?.scholarshipId
  );

  useEffect(() => {
    let cancelled = false;
    if (!activeRecord || !activeScholarship) return;
    setLoadingPrep(true);
    setMcqAnswers({});
    fetchInterviewPrepPackage(
      profile,
      activeScholarship,
      gapData,
      activeRecord.activeRoundNumber || 1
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
    activeRecord?.scholarshipId,
    activeRecord?.activeRoundNumber,
    activeScholarship,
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

  if (trackRecords.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm text-slate-300">
        Submit at least one application in Stage 4 to unlock Multi-Round Interview Alerts &amp; Prep Co-Pilot.
      </div>
    );
  }

  const interviewAlerts = trackRecords.filter(
    (r) =>
      r.currentStage === 'Round 1 Interview' || r.currentStage === 'Round 2 Panel'
  );

  const mcqAnsweredCount = prepPkg
    ? prepPkg.mcqs.filter((q) => mcqAnswers[q.id] !== undefined).length
    : 0;
  const mcqCorrectCount = prepPkg
    ? prepPkg.mcqs.filter((q) => mcqAnswers[q.id] === q.correctIndex).length
    : 0;

  return (
    <div className="space-y-5">
      {/* Proactive Interview Alerts Banner */}
      {interviewAlerts.length > 0 && (
        <section
          role="status"
          aria-live="polite"
          className="rounded-2xl border border-amber-500/45 bg-gradient-to-r from-amber-950/50 via-slate-900 to-slate-900 p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-amber-500/20 p-2 text-amber-300">
                <BellRing className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-amber-200">
                  Active Interview Alert: {interviewAlerts.length} Evaluation Round(s) Scheduled
                </h3>
                <p className="text-xs text-slate-300">
                  {interviewAlerts
                    .map((a) => `${a.scholarshipName} (${a.currentStage})`)
                    .join(' · ')}
                </p>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Application Pipeline Tracker */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/75 p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Stage 5 · Multi-Round Tracker &amp; Interview Co-Pilot
            </span>
            <h2 className="mt-1.5 text-lg font-bold text-white">
              Submitted Applications &amp; Evaluation Rounds
            </h2>
          </div>
          <span className="text-xs text-slate-400">
            Click &ldquo;Advance Stage&rdquo; to simulate multi-round progression &amp; awards
          </span>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {trackRecords.map((rec) => {
            const isSelected = rec.scholarshipId === activeRecord?.scholarshipId;
            return (
              <div
                key={rec.scholarshipId}
                className={`rounded-xl border p-3.5 transition ${
                  isSelected
                    ? 'border-indigo-500/70 bg-indigo-950/30'
                    : 'border-slate-800 bg-slate-950/70'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setSelectedSchId(rec.scholarshipId)}
                    className="text-left"
                  >
                    <div className="text-sm font-semibold text-white hover:text-indigo-300">
                      {rec.scholarshipName}
                    </div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {rec.trackingId} · {rec.interviewWindowLabel}
                    </div>
                  </button>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      rec.currentStage === 'Awarded'
                        ? 'bg-emerald-500/20 text-emerald-300'
                        : rec.currentStage.includes('Round')
                          ? 'bg-amber-500/20 text-amber-300'
                          : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {rec.currentStage}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {rec.currentStage !== 'Awarded' ? (
                    <>
                      <button
                        type="button"
                        onClick={() => onAdvanceApplicationStage(rec.scholarshipId)}
                        className="rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
                      >
                        Advance Stage
                      </button>
                      <button
                        type="button"
                        onClick={() => onMarkAwardedAndOpenRenewal(rec.scholarshipId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25"
                      >
                        <Award className="h-3.5 w-3.5" aria-hidden="true" />
                        Mark Awarded → Renewal
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onMarkAwardedAndOpenRenewal(rec.scholarshipId)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Open Next-Year Renewal Tracker
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Tailored Interview Prep Hub */}
      {activeRecord && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/80 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
            <div>
              <h3 className="text-base font-bold text-white">
                Interview Prep Hub — {activeRecord.scholarshipName}
              </h3>
              <p className="text-xs text-slate-400">
                Grounded in your Stage 1 profile &amp; Stage 3 essays ·{' '}
                {prepPkg?.generatedBy === 'gemini'
                  ? 'Enhanced by Google Gemini API'
                  : 'EduBridge Grounded Prep Engine'}
              </p>
            </div>

            <div role="tablist" aria-label="Interview preparation modules" className="flex gap-1.5">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'video'}
                onClick={() => setActiveTab('video')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  activeTab === 'video'
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-indigo-400'
                }`}
              >
                <PlayCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Video Guide
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'pdf'}
                onClick={() => setActiveTab('pdf')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  activeTab === 'pdf'
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-indigo-400'
                }`}
              >
                <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                PDF Notes
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'mcq'}
                onClick={() => setActiveTab('mcq')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  activeTab === 'mcq'
                    ? 'bg-indigo-600 text-white'
                    : 'border border-slate-700 bg-slate-950 text-slate-300 hover:border-indigo-400'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                Clarity MCQs ({mcqCorrectCount}/{prepPkg?.mcqs.length || 5})
              </button>
            </div>
          </div>

          {loadingPrep || !prepPkg ? (
            <p className="py-10 text-center text-sm text-slate-400">
              Synthesizing tailored interview guide from your submitted application…
            </p>
          ) : (
            <div className="mt-5">
              {activeTab === 'video' && (
                <VideoGuidePlayer
                  title={prepPkg.videoGuide.title}
                  scenes={prepPkg.videoGuide.scenes}
                />
              )}

              {activeTab === 'pdf' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/70 p-3">
                    <span className="text-xs text-slate-300">
                      Download your personalized, application-aligned prep brief as a valid `.pdf` file.
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadPdf}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download PDF Notes
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-400"
                      >
                        <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                        Print
                      </button>
                    </div>
                  </div>

                  <div className="space-y-4 rounded-xl border border-slate-800 bg-slate-950/80 p-5 text-sm">
                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-indigo-300">
                        Executive Summary
                      </h4>
                      <p className="mt-1 text-slate-200">
                        {prepPkg.pdfNotes.executiveSummary}
                      </p>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                        Key Talking Points
                      </h4>
                      <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-slate-300">
                        {prepPkg.pdfNotes.keyTalkingPoints.map((pt) => (
                          <li key={pt}>{pt}</li>
                        ))}
                      </ul>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-sky-300">
                        Consistency With Submitted Application
                      </h4>
                      <div className="mt-2 grid gap-2.5 md:grid-cols-3">
                        {prepPkg.pdfNotes.applicationAlignment.map((al) => (
                          <div
                            key={al.topic}
                            className="rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs"
                          >
                            <div className="font-semibold text-white">{al.topic}</div>
                            <p className="mt-1 text-slate-300">{al.submittedHighlight}</p>
                            <p className="mt-1.5 text-emerald-300">{al.panelAdvice}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        Likely Panel Questions &amp; Frameworks
                      </h4>
                      <div className="mt-2 space-y-2">
                        {prepPkg.pdfNotes.likelyQuestions.map((q) => (
                          <div
                            key={q.question}
                            className="rounded-lg border border-slate-800 bg-slate-900 p-3 text-xs"
                          >
                            <div className="font-semibold text-white">Q: {q.question}</div>
                            <p className="mt-1 text-slate-300">
                              Strategy: {q.suggestedApproach}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {activeTab === 'mcq' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-indigo-500/30 bg-indigo-950/30 px-4 py-3 text-xs">
                    <span className="text-indigo-200">
                      Test factual recall, consistency with your submitted application, and clarity of thought.
                    </span>
                    <span className="font-bold text-white">
                      Score: {mcqCorrectCount} / {prepPkg.mcqs.length} ({mcqAnsweredCount} answered)
                    </span>
                  </div>

                  {prepPkg.mcqs.map((q, idx) => {
                    const chosen = mcqAnswers[q.id];
                    const isAnswered = chosen !== undefined;
                    return (
                      <fieldset
                        key={q.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/75 p-4"
                      >
                        <legend className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
                          <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[11px] text-indigo-300">
                            Q{idx + 1} · {q.groundingTag}
                          </span>
                          <span>{q.question}</span>
                        </legend>

                        <div className="space-y-2">
                          {q.options.map((opt, optIdx) => {
                            const selectedThis = chosen === optIdx;
                            const isCorrectOpt = optIdx === q.correctIndex;
                            let btnStyle =
                              'border-slate-800 bg-slate-900 text-slate-200 hover:border-indigo-400';
                            if (isAnswered) {
                              if (isCorrectOpt) {
                                btnStyle =
                                  'border-emerald-500/60 bg-emerald-950/40 text-emerald-200';
                              } else if (selectedThis) {
                                btnStyle =
                                  'border-rose-500/60 bg-rose-950/40 text-rose-200';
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
                                    className="h-4 w-4 shrink-0 text-emerald-400"
                                    aria-hidden="true"
                                  />
                                )}
                                {isAnswered && selectedThis && !isCorrectOpt && (
                                  <XCircle
                                    className="h-4 w-4 shrink-0 text-rose-400"
                                    aria-hidden="true"
                                  />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        {isAnswered && (
                          <p className="mt-2.5 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-300">
                            <strong className="text-indigo-300">Explanation:</strong>{' '}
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
        </section>
      )}
    </div>
  );
};
