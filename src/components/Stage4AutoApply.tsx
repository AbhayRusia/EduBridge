import React, { useState } from 'react';
import {
  ArrowLeft,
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
} from 'lucide-react';
import type { PreparedApplication } from '../types/edubridge';

interface Stage4AutoApplyProps {
  preparedApps: PreparedApplication[];
  isExecuting: boolean;
  onRunAutonomousPrepare: () => Promise<void>;
  onToggleDeclaration: (scholarshipId: string, accepted: boolean) => void;
  onApproveAndSubmitOne: (scholarshipId: string) => Promise<void>;
  onApproveAndSubmitAll: () => Promise<void>;
  onBackToGaps: () => void;
  onProceedToDashboard: () => void;
}

export const Stage4AutoApply: React.FC<Stage4AutoApplyProps> = ({
  preparedApps,
  isExecuting,
  onRunAutonomousPrepare,
  onToggleDeclaration,
  onApproveAndSubmitOne,
  onApproveAndSubmitAll,
  onBackToGaps,
  onProceedToDashboard,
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
    <div className="space-y-6">
      {/* Header & Execution Controls */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              Page 4 · Autonomous Multi-Application Agent
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F2744]">
              Autonomous Mapping, Error Recovery &amp; Final Approval Gate
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              EduBridge maps your profile into each portal schema, detects and auto-fixes formatting errors (CGPA-to-percentage conversion, IFSC normalization), and pauses at the student approval checkpoint before submission.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToGaps}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Gap Fields
            </button>
            <button
              type="button"
              disabled={isExecuting}
              onClick={onRunAutonomousPrepare}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
            >
              <Bot className="h-4 w-4" aria-hidden="true" />
              {isExecuting
                ? 'Agent Preparing Portals…'
                : preparedApps.length > 0
                  ? 'Re-Run Portal Preparation'
                  : 'Run Autonomous Auto-Apply Agent'}
            </button>
          </div>
        </div>

        {preparedApps.length > 0 && (
          <div className="mt-5 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Prepared Portals</div>
              <div className="mt-0.5 font-mono text-xl font-bold text-[#0F2744] tabular-nums">
                {preparedApps.length}
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
              <div className="text-xs text-amber-800">Awaiting Student Approval</div>
              <div className="mt-0.5 font-mono text-xl font-bold text-amber-900 tabular-nums">
                {awaitingCount}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <div className="text-xs text-emerald-800">Submitted &amp; Saved</div>
              <div className="mt-0.5 font-mono text-xl font-bold text-emerald-900 tabular-nums">
                {submittedCount}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Batch Approval Bar */}
      {awaitingCount > 0 && (
        <section
          aria-label="Human Approval Gate Controls"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4"
        >
          <div className="flex items-center gap-2.5 text-xs text-amber-950">
            <Lock className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <span>
              <strong>Human Approval Gate Active:</strong> Review the mapped payloads and check each declaration box below, then approve submission.
            </span>
          </div>
          <button
            type="button"
            disabled={!allAwaitingHaveDeclaration || isExecuting}
            onClick={onApproveAndSubmitAll}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-40"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            Approve &amp; Submit All Reviewed ({awaitingCount})
          </button>
        </section>
      )}

      {/* Prepared Application Cards */}
      {preparedApps.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <Bot className="mx-auto h-8 w-8 text-[#1D4ED8]" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            Click &ldquo;Run Autonomous Auto-Apply Agent&rdquo; to map fields, run sandboxed validation, and inspect each application payload.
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
                className={`rounded-xl border p-5 transition ${
                  isSubmitted
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : app.status === 'blocked'
                      ? 'border-rose-200 bg-rose-50/40'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#0F2744]">
                        {app.scholarshipName}
                      </h2>
                      {isSubmitted ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Submitted
                        </span>
                      ) : app.status === 'awaiting_approval' ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                          <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                          Awaiting Your Approval
                        </span>
                      ) : (
                        <span className="rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-800">
                          Blocked — Fix Bank Details
                        </span>
                      )}
                    </div>
                    <p className="mt-1 font-mono text-xs text-slate-600">
                      {app.portalUrl} · {app.awardLabel}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      setExpandedId(isExpanded ? null : app.scholarshipId)
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {isExpanded ? (
                      <>
                        Hide Payload <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        Inspect Mapped Payload <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                {app.autonomousRecoveries.length > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Autonomous Validation Recoveries ({app.autonomousRecoveries.length})
                    </div>
                    <ul className="mt-2 space-y-1.5 text-xs text-slate-800">
                      {app.autonomousRecoveries.map((rec) => (
                        <li key={rec.issueCode} className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded border border-amber-300 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-amber-900">
                            {rec.issueCode}
                          </span>
                          <span className="line-through text-rose-700">{rec.beforeValue}</span>
                          <span aria-hidden="true">→</span>
                          <span className="font-semibold text-emerald-800">
                            {rec.afterValue}
                          </span>
                          <span className="text-slate-600">— {rec.resolutionNote}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {isExpanded && (
                  <div className="mt-3 grid gap-4 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs md:grid-cols-2">
                    <div>
                      <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-600">
                        Mapped Portal Fields
                      </h3>
                      <dl className="space-y-1.5">
                        {Object.entries(app.mappedPayload).map(([k, v]) => (
                          <div key={k} className="border-b border-slate-200 pb-1">
                            <dt className="font-mono text-[10px] font-semibold text-[#1D4ED8]">{k}</dt>
                            <dd className="mt-0.5 break-words text-slate-800">{v}</dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                    <div>
                      <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-600">
                        Attached Verified Documents ({app.attachedDocs.length})
                      </h3>
                      <ul className="space-y-1.5">
                        {app.attachedDocs.map((d) => (
                          <li
                            key={`${d.label}-${d.fileName}`}
                            className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
                          >
                            <span className="font-medium text-slate-800">{d.label}</span>
                            <span className="font-mono text-[11px] text-emerald-700">
                              {d.fileName}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {isSubmitted ? (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs">
                    <div>
                      <span className="font-semibold text-emerald-900">
                        Confirmation Tracking ID:
                      </span>{' '}
                      <span className="font-mono font-bold text-[#0F2744]">{app.trackingId}</span>
                    </div>
                    <div className="font-mono text-[11px] text-slate-600">
                      Receipt: {app.portalReceiptHash}
                    </div>
                  </div>
                ) : (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <label className="flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                      <input
                        type="checkbox"
                        checked={app.declarationAccepted}
                        onChange={(e) =>
                          onToggleDeclaration(app.scholarshipId, e.target.checked)
                        }
                        className="h-4 w-4 rounded border-slate-300 text-[#1D4ED8]"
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
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:opacity-40"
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

      {/* Proceed to Dashboard */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-600">
          {submittedCount > 0
            ? `${submittedCount} application(s) submitted and synced to your Student Dashboard.`
            : 'Approve and submit at least one application to track interviews and renewals in My Dashboard.'}
        </p>
        <button
          type="button"
          disabled={submittedCount === 0}
          onClick={onProceedToDashboard}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2744] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173761] disabled:opacity-50"
        >
          Open My Student Dashboard
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
