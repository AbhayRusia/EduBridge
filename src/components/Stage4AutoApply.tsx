import React, { useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Lock,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { PreparedApplication } from '../types/edubridge';

interface Stage4AutoApplyProps {
  preparedApps: PreparedApplication[];
  isExecuting: boolean;
  onRunAutonomousPrepare: () => Promise<void>;
  onToggleDeclaration: (scholarshipId: string, accepted: boolean) => void;
  onApproveAndSubmitOne: (scholarshipId: string) => Promise<void>;
  onApproveAndSubmitAll: () => Promise<void>;
  onProceedToInterviews: () => void;
}

export const Stage4AutoApply: React.FC<Stage4AutoApplyProps> = ({
  preparedApps,
  isExecuting,
  onRunAutonomousPrepare,
  onToggleDeclaration,
  onApproveAndSubmitOne,
  onApproveAndSubmitAll,
  onProceedToInterviews,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const awaitingCount = preparedApps.filter(
    (a) => a.status === 'awaiting_approval'
  ).length;
  const submittedCount = preparedApps.filter((a) => a.status === 'submitted').length;
  const allAwaitingHaveDeclaration = preparedApps
    .filter((a) => a.status === 'awaiting_approval')
    .every((a) => a.declarationAccepted);

  return (
    <div className="space-y-5">
      {/* Header & Sandboxed Portal Control */}
      <section className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              Stage 4 · Sandboxed Multi-Portal Execution &amp; Approval Gate
            </span>
            <h2 className="mt-2 text-xl font-bold text-white">
              Autonomous Form-Filling, Error Recovery &amp; Human Review
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              EduBridge maps your data into each sandboxed portal schema, catches and fixes validation errors (such as CGPA-to-percentage conversion or lowercase IFSC), and pauses at the{' '}
              <strong className="text-rose-300">Review &amp; Approve Checkpoint</strong> before final submission.
            </p>
          </div>

          <button
            type="button"
            disabled={isExecuting}
            onClick={onRunAutonomousPrepare}
            className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
          >
            <Bot className="h-4 w-4" aria-hidden="true" />
            {isExecuting
              ? 'Agent Preparing Portals…'
              : preparedApps.length > 0
                ? 'Re-Run Portal Preparation'
                : 'Run Autonomous Auto-Apply Agent'}
          </button>
        </div>

        {/* Status Pills */}
        {preparedApps.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-3 text-xs">
            <span className="rounded-lg border border-slate-700 bg-slate-950/80 px-3 py-1.5 text-slate-200">
              Prepared: <strong>{preparedApps.length}</strong>
            </span>
            <span className="rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-1.5 text-rose-200">
              Awaiting Student Approval: <strong>{awaitingCount}</strong>
            </span>
            <span className="rounded-lg border border-emerald-500/30 bg-emerald-950/30 px-3 py-1.5 text-emerald-200">
              Submitted to Sandbox: <strong>{submittedCount}</strong>
            </span>
          </div>
        )}
      </section>

      {/* Batch Approval Bar */}
      {awaitingCount > 0 && (
        <section
          aria-label="Human Approval Gate Controls"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/40 bg-rose-950/25 p-4"
        >
          <div className="flex items-center gap-2.5 text-xs text-rose-200">
            <Lock className="h-4 w-4 shrink-0 text-rose-400" aria-hidden="true" />
            <span>
              <strong>Human Approval Gate Active:</strong> Check each declaration box below after inspecting mapped fields, then approve submission.
            </span>
          </div>
          <button
            type="button"
            disabled={!allAwaitingHaveDeclaration || isExecuting}
            onClick={onApproveAndSubmitAll}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Approve &amp; Submit All Reviewed ({awaitingCount})
          </button>
        </section>
      )}

      {/* Prepared Application Cards inside Sandboxed Portal */}
      {preparedApps.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-700 bg-slate-900/50 p-10 text-center">
          <Bot className="mx-auto h-8 w-8 text-indigo-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-200">
            Click &ldquo;Run Autonomous Auto-Apply Agent&rdquo; to map fields, run sandboxed portal validation, and prepare your applications for review.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {preparedApps.map((app) => {
            const isExpanded = expandedId === app.scholarshipId;
            const isSubmitted = app.status === 'submitted';

            return (
              <article
                key={app.scholarshipId}
                className={`rounded-2xl border p-5 transition ${
                  isSubmitted
                    ? 'border-emerald-500/50 bg-emerald-950/20'
                    : app.status === 'blocked'
                      ? 'border-rose-500/50 bg-rose-950/20'
                      : 'border-slate-800 bg-slate-900/80'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-white">
                        {app.scholarshipName}
                      </h3>
                      {isSubmitted ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Submitted
                        </span>
                      ) : app.status === 'awaiting_approval' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          Awaiting Your Approval
                        </span>
                      ) : (
                        <span className="rounded-full bg-rose-500/20 px-2.5 py-0.5 text-[11px] font-semibold text-rose-300">
                          Blocked — Fix Bank Details in Stage 3
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-[11px] text-sky-300">
                      Portal Endpoint: {app.portalUrl} · {app.awardLabel}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : app.scholarshipId)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-indigo-400"
                  >
                    {isExpanded ? (
                      <>
                        Hide Portal Payload <ChevronUp className="h-3.5 w-3.5" />
                      </>
                    ) : (
                      <>
                        Inspect Sandboxed Payload <ChevronDown className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>

                {/* Autonomous Validation Recoveries */}
                {app.autonomousRecoveries.length > 0 && (
                  <div className="mt-3 rounded-xl border border-amber-500/35 bg-amber-950/25 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Autonomous Validation Recoveries ({app.autonomousRecoveries.length})
                    </div>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-200">
                      {app.autonomousRecoveries.map((rec) => (
                        <li key={rec.issueCode} className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono text-[10px] text-amber-200">
                            {rec.issueCode}
                          </span>
                          <span className="line-through text-rose-300">{rec.beforeValue}</span>
                          <span aria-hidden="true">→</span>
                          <span className="font-semibold text-emerald-300">
                            {rec.afterValue}
                          </span>
                          <span className="text-slate-400">— {rec.resolutionNote}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {/* Collapsible Sandboxed Portal Inspector */}
                {isExpanded && (
                  <div className="mt-3 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/90 p-3.5 text-xs md:grid-cols-2">
                    <div>
                      <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-400">
                        Mapped Portal Fields
                      </h4>
                      <dl className="space-y-1.5">
                        {Object.entries(app.mappedPayload).map(([k, v]) => (
                          <div key={k} className="border-b border-slate-800/70 pb-1">
                            <dt className="font-mono text-[10px] text-sky-300">{k}</dt>
                            <dd className="mt-0.5 break-words text-slate-200">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    <div>
                      <h4 className="mb-2 font-semibold uppercase tracking-wider text-slate-400">
                        Attached Verified Documents ({app.attachedDocs.length})
                      </h4>
                      <ul className="space-y-1.5">
                        {app.attachedDocs.map((d) => (
                          <li
                            key={`${d.label}-${d.fileName}`}
                            className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-2.5 py-1.5"
                          >
                            <span className="text-slate-200">{d.label}</span>
                            <span className="font-mono text-[10px] text-emerald-300">
                              {d.fileName}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {/* Approval Gate or Receipt */}
                {isSubmitted ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/40 px-4 py-3 text-xs">
                    <div>
                      <span className="font-semibold text-emerald-300">
                        Portal Confirmation Tracking ID:
                      </span>{' '}
                      <span className="font-mono font-bold text-white">{app.trackingId}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-300">
                      Receipt: {app.portalReceiptHash}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-200">
                      <input
                        type="checkbox"
                        checked={app.declarationAccepted}
                        onChange={(e) =>
                          onToggleDeclaration(app.scholarshipId, e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-600 text-indigo-500"
                      />
                      I have reviewed the mapped fields &amp; essays and authorize final submission.
                    </label>
                    <button
                      type="button"
                      disabled={
                        !app.declarationAccepted ||
                        app.status === 'blocked' ||
                        isExecuting
                      }
                      onClick={() => onApproveAndSubmitOne(app.scholarshipId)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      Approve &amp; Submit
                    </button>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Proceed to Stage 5 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <p className="text-xs text-slate-300">
          {submittedCount > 0
            ? `${submittedCount} application(s) submitted! Track interview rounds and launch your tailored Prep Co-Pilot.`
            : 'Approve and submit at least one application to activate Stage 5 interview alerts.'}
        </p>
        <button
          type="button"
          disabled={submittedCount === 0}
          onClick={onProceedToInterviews}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
        >
          Open Multi-Round Interview Prep Hub
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
