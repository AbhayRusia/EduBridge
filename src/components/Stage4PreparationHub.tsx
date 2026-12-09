import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Copy,
  ExternalLink,
  Info,
  RefreshCw,
} from 'lucide-react';
import type { PreparedApplication } from '../types/edubridge';

interface Stage4PreparationHubProps {
  preparedApps: PreparedApplication[];
  isPreparing: boolean;
  onPrepareApplicationPacks: () => Promise<void>;
  onMarkOpenedOfficialPage: (scholarshipId: string) => Promise<void>;
  onBackToGaps: () => void;
  onProceedToDashboard: () => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const Stage4PreparationHub: React.FC<Stage4PreparationHubProps> = ({
  preparedApps,
  isPreparing,
  onPrepareApplicationPacks,
  onMarkOpenedOfficialPage,
  onBackToGaps,
  onProceedToDashboard,
}) => {
  const [expandedId, setExpandedId] = useState<string | null>(
    () => preparedApps[0]?.scholarshipId ?? null
  );
  const [copiedFieldKey, setCopiedFieldKey] = useState<string | null>(null);

  const preparingCount = preparedApps.filter((a) => a.status === 'preparing').length;
  const readyCount = preparedApps.filter((a) => a.status === 'ready_to_apply').length;
  const openedCount = preparedApps.filter((a) => a.status === 'opened_official_page').length;

  const handleCopyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedFieldKey(key);
      setTimeout(() => {
        setCopiedFieldKey((cur) => (cur === key ? null : cur));
      }, 1600);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  return (
    <div className="space-y-6">
      {/* Header & Honest Portal Boundary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              Page 4 · Prepared Application Packs &amp; Official Portals
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F2744]">
              Review Your Prepared Details &amp; Apply on Official Websites
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              EduBridge formats your profile, checks for common errors (like CGPA-to-percentage conversion and uppercase IFSC codes), and organizes your documents and SOP drafts—then links you directly to each scholarship provider&apos;s official application page.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onBackToGaps}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Edit Checklist &amp; SOPs
            </button>
            <button
              type="button"
              disabled={isPreparing}
              onClick={() => void onPrepareApplicationPacks()}
              className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-4 w-4 ${isPreparing ? 'animate-spin' : ''}`} aria-hidden="true" />
              {isPreparing
                ? 'Preparing Packs…'
                : preparedApps.length > 0
                  ? 'Refresh Prepared Packs'
                  : 'Generate Prepared Packs'}
            </button>
          </div>
        </div>

        <div
          role="note"
          className="flex items-start gap-2.5 rounded-lg border border-blue-200 bg-blue-50/70 px-4 py-3 text-xs text-[#0F2744]"
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
          <div>
            <strong>Important:</strong> EduBridge does not upload your data to or submit applications on external government or foundation portals. You must review and submit your application directly on each provider&apos;s official website using the links below.
          </div>
        </div>

        {preparedApps.length > 0 && (
          <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
              <div className="text-xs text-slate-500">Preparing application</div>
              <div className="mt-0.5 font-mono text-xl font-bold text-amber-700 tabular-nums">
                {preparingCount}
              </div>
            </div>
            <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
              <div className="text-xs text-blue-900">Ready to apply</div>
              <div className="mt-0.5 font-mono text-xl font-bold text-[#1D4ED8] tabular-nums">
                {readyCount}
              </div>
            </div>
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
              <div className="text-xs text-emerald-800">Opened official application page</div>
              <div className="mt-0.5 font-mono text-xl font-bold text-emerald-900 tabular-nums">
                {openedCount}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Prepared Application Pack Cards */}
      {preparedApps.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-10 text-center">
          <ClipboardCheck className="mx-auto h-8 w-8 text-[#1D4ED8]" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            Click &ldquo;Generate Prepared Packs&rdquo; to format your answers, run validation checks, and open official scholarship portal links.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {preparedApps.map((app) => {
            const isExpanded = expandedId === app.scholarshipId;
            const hasSafeUrl = isSafeHttpUrl(app.portalUrl);
            const isOpened = app.status === 'opened_official_page';
            const isPreparingStatus = app.status === 'preparing';

            return (
              <article
                key={app.scholarshipId}
                className={`rounded-xl border p-5 transition ${
                  isOpened
                    ? 'border-emerald-200 bg-emerald-50/30'
                    : isPreparingStatus
                      ? 'border-amber-200 bg-amber-50/30'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base font-bold text-[#0F2744]">
                        {app.scholarshipName}
                      </h2>
                      {isOpened ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                          Opened official application page
                        </span>
                      ) : isPreparingStatus ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-900">
                          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                          Preparing application
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8]">
                          <ClipboardCheck className="h-3 w-3" aria-hidden="true" />
                          Ready to apply
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      <span className="font-medium">{app.provider}</span> ·{' '}
                      <span className="font-mono text-[#1D4ED8]">{app.portalUrl}</span> ·{' '}
                      <span className="font-mono font-semibold text-emerald-700">{app.awardLabel}</span>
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
                        Hide Prepared Details <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    ) : (
                      <>
                        View Prepared Answers &amp; Checklist <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                      </>
                    )}
                  </button>
                </div>

                {app.validationIssuesFound.some((v) => v.severity === 'error') && (
                  <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <div className="font-bold">Items to fix before applying on the official portal:</div>
                    <ul className="mt-1 list-disc space-y-1 pl-4">
                      {app.validationIssuesFound
                        .filter((v) => v.severity === 'error')
                        .map((v) => (
                          <li key={v.code}>{v.message}</li>
                        ))}
                    </ul>
                  </div>
                )}

                {app.autonomousRecoveries.length > 0 && (
                  <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      Formatting Checks Applied for Official Portal ({app.autonomousRecoveries.length})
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
                        Prepared Answers (Copy to Official Form)
                      </h3>
                      <dl className="space-y-1.5">
                        {Object.entries(app.mappedPayload).map(([k, v]) => {
                          const fieldKey = `${app.scholarshipId}::${k}`;
                          const isCopied = copiedFieldKey === fieldKey;
                          return (
                            <div
                              key={k}
                              className="flex items-start justify-between gap-2 border-b border-slate-200 pb-1.5"
                            >
                              <div className="min-w-0 flex-1">
                                <dt className="font-mono text-[10px] font-semibold text-[#1D4ED8]">{k}</dt>
                                <dd className="mt-0.5 break-words text-slate-800">{v}</dd>
                              </div>
                              <button
                                type="button"
                                onClick={() => void handleCopyValue(fieldKey, v)}
                                title={`Copy ${k}`}
                                className="inline-flex shrink-0 items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                              >
                                {isCopied ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-600" aria-hidden="true" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" aria-hidden="true" />
                                    Copy
                                  </>
                                )}
                              </button>
                            </div>
                          );
                        })}
                      </dl>
                    </div>
                    <div>
                      <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-600">
                        Document Checklist ({app.attachedDocs.length})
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

                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                  <p className="text-xs text-slate-600">
                    {isOpened
                      ? 'Official page opened. Once you complete submission on the provider website, update your progress in My Dashboard.'
                      : 'Review your prepared answers above, then open the official website to complete and submit your application.'}
                  </p>
                  {hasSafeUrl ? (
                    <a
                      href={app.portalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => void onMarkOpenedOfficialPage(app.scholarshipId)}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white transition ${
                        isOpened
                          ? 'bg-[#0F2744] hover:bg-[#173761]'
                          : 'bg-[#1D4ED8] hover:bg-blue-800'
                      }`}
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      Open Official Application Page
                    </a>
                  ) : (
                    <span className="text-xs font-medium text-rose-700">
                      Official portal link unavailable
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Proceed to Dashboard */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-600">
          {preparedApps.length > 0
            ? `${preparedApps.length} prepared scholarship(s) saved to your Student Tracker so you can update stages, prep for interviews, and track renewals.`
            : 'Generate your prepared packs above to track them in My Dashboard.'}
        </p>
        <button
          type="button"
          onClick={onProceedToDashboard}
          className="inline-flex items-center gap-2 rounded-lg bg-[#0F2744] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#173761]"
        >
          Open My Student Dashboard
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
