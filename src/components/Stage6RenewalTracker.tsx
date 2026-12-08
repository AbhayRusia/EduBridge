import React from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarClock,
  CheckCircle2,
  FastForward,
  RefreshCw,
  Send,
  Upload,
} from 'lucide-react';
import type { RenewalRecord, Scholarship } from '../types/edubridge';
import { getRenewalNotificationBanner } from '../core/renewalEngine';

interface Stage6RenewalTrackerProps {
  renewals: RenewalRecord[];
  scholarships: Scholarship[];
  onAdvanceTimeline: (scholarshipId: string) => void;
  onUpdateRenewalFields: (
    scholarshipId: string,
    patch: Partial<Pick<RenewalRecord, 'latestCGPA' | 'backlogsCount' | 'updatedIncomeLPA' | 'promotedToYear'>>
  ) => void;
  onToggleRenewalDoc: (
    scholarshipId: string,
    docKey: keyof RenewalRecord['docsUploaded']
  ) => void;
  onSubmitRenewal: (scholarshipId: string) => void;
}

const TIMELINE_STEPS: Array<{ month: RenewalRecord['timelineMonth']; label: string }> = [
  { month: 0, label: 'Awarded (M0)' },
  { month: 9, label: 'Pre-Alert (M9)' },
  { month: 11, label: 'Window Open (M11)' },
  { month: 12, label: 'Final Week (M12)' },
];

export const Stage6RenewalTracker: React.FC<Stage6RenewalTrackerProps> = ({
  renewals,
  scholarships,
  onAdvanceTimeline,
  onUpdateRenewalFields,
  onToggleRenewalDoc,
  onSubmitRenewal,
}) => {
  if (renewals.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm text-slate-300">
        Mark at least one application as <strong>Awarded</strong> in Stage 5 to activate the Proactive Next-Year Renewal Tracker.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-indigo-500/40 bg-gradient-to-br from-indigo-950/70 via-slate-900 to-slate-900 p-5">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
          <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
          Stage 6 · Proactive Next-Year Renewal &amp; Retention Agent
        </span>
        <h2 className="mt-2 text-xl font-bold text-white">
          Protect Your Award Across Every Academic Year
        </h2>
        <p className="mt-1 max-w-2xl text-sm text-slate-300">
          Winning Year 1 is only the start. EduBridge monitors renewal deadlines, re-checks updated CGPA &amp; income rules in real time, and guides you through Year-2 submission. Use{' '}
          <strong>Simulate Next Academic Year</strong> below to test proactive alerts.
        </p>
      </section>

      {renewals.map((rec) => {
        const sch = scholarships.find((s) => s.id === rec.scholarshipId);
        if (!sch) return null;
        const banner = getRenewalNotificationBanner(rec, sch);
        const allDocsDone =
          rec.docsUploaded.latestMarksheet &&
          rec.docsUploaded.updatedIncomeCert &&
          rec.docsUploaded.bonafideContinuation;

        const bannerStyles =
          banner.level === 'success'
            ? 'border-emerald-500/40 bg-emerald-950/30 text-emerald-200'
            : banner.level === 'urgent'
              ? 'border-rose-500/50 bg-rose-950/35 text-rose-200'
              : banner.level === 'warning'
                ? 'border-amber-500/45 bg-amber-950/30 text-amber-200'
                : 'border-sky-500/40 bg-sky-950/25 text-sky-200';

        return (
          <article
            key={rec.scholarshipId}
            className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/80 p-5"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-white">{rec.scholarshipName}</h3>
                <p className="text-xs text-slate-400">
                  Annual Award: ₹{rec.awardAmountINR.toLocaleString('en-IN')} · Min Renewal CGPA:{' '}
                  {sch.renewalPolicy.minRenewalCGPA} · Max Income: ₹
                  {sch.renewalPolicy.maxRenewalIncomeLPA} LPA
                </p>
              </div>
              {sch.renewalPolicy.renewable && !rec.renewalSubmitted && (
                <button
                  type="button"
                  onClick={() => onAdvanceTimeline(rec.scholarshipId)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/50 bg-indigo-500/20 px-3.5 py-2 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/30"
                >
                  <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
                  Simulate Next Academic Year / Advance Timeline
                </button>
              )}
            </div>

            {/* Timeline Progress Bar */}
            {sch.renewalPolicy.renewable && (
              <div className="grid grid-cols-4 gap-2">
                {TIMELINE_STEPS.map((st) => {
                  const active = rec.timelineMonth >= st.month;
                  return (
                    <div
                      key={st.month}
                      className={`rounded-lg border px-2.5 py-1.5 text-center text-[11px] font-medium ${
                        active
                          ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                          : 'border-slate-800 bg-slate-950 text-slate-500'
                      }`}
                    >
                      {st.label}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Proactive Alert Banner */}
            <div
              role="status"
              aria-live="polite"
              className={`flex items-start gap-3 rounded-xl border p-3.5 ${bannerStyles}`}
            >
              <Bell className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <div className="text-sm font-bold">{banner.headline}</div>
                <p className="mt-0.5 text-xs opacity-90">{banner.subtext}</p>
              </div>
            </div>

            {sch.renewalPolicy.renewable && (
              <>
                {/* Next-Year Progress & Constraint Check */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label
                      htmlFor={`ren-cgpa-${rec.scholarshipId}`}
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Latest Year-End CGPA
                    </label>
                    <input
                      id={`ren-cgpa-${rec.scholarshipId}`}
                      type="number"
                      step="0.1"
                      min="0"
                      max="10"
                      disabled={rec.renewalSubmitted}
                      value={rec.latestCGPA}
                      onChange={(e) =>
                        onUpdateRenewalFields(rec.scholarshipId, {
                          latestCGPA: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`ren-backlogs-${rec.scholarshipId}`}
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Active Backlogs
                    </label>
                    <input
                      id={`ren-backlogs-${rec.scholarshipId}`}
                      type="number"
                      min="0"
                      disabled={rec.renewalSubmitted}
                      value={rec.backlogsCount}
                      onChange={(e) =>
                        onUpdateRenewalFields(rec.scholarshipId, {
                          backlogsCount: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`ren-income-${rec.scholarshipId}`}
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Updated Family Income (LPA)
                    </label>
                    <input
                      id={`ren-income-${rec.scholarshipId}`}
                      type="number"
                      step="0.1"
                      min="0"
                      disabled={rec.renewalSubmitted}
                      value={rec.updatedIncomeLPA}
                      onChange={(e) =>
                        onUpdateRenewalFields(rec.scholarshipId, {
                          updatedIncomeLPA: Number(e.target.value),
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`ren-promo-${rec.scholarshipId}`}
                      className="mb-1 block text-xs font-medium text-slate-300"
                    >
                      Promotion Status
                    </label>
                    <input
                      id={`ren-promo-${rec.scholarshipId}`}
                      type="text"
                      disabled={rec.renewalSubmitted}
                      value={rec.promotedToYear}
                      onChange={(e) =>
                        onUpdateRenewalFields(rec.scholarshipId, {
                          promotedToYear: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                    />
                  </div>
                </div>

                {/* Next-Year Renewal Documents */}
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
                        onClick={() => onToggleRenewalDoc(rec.scholarshipId, key)}
                        className={`flex items-center justify-between rounded-xl border p-3 text-left text-xs transition ${
                          done
                            ? 'border-emerald-500/40 bg-emerald-950/25 text-emerald-200'
                            : 'border-slate-800 bg-slate-950/70 text-slate-300 hover:border-indigo-400'
                        }`}
                      >
                        <span className="font-medium">{label}</span>
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        ) : (
                          <Upload className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Live Agent Guidance */}
                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5">
                  <div className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-indigo-300">
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Agent Renewal Guidance ({rec.eligibilityStatus.toUpperCase()})
                  </div>
                  <ul className="space-y-1 text-xs text-slate-300">
                    {rec.agentGuidance.map((g) => (
                      <li key={g} className="flex items-start gap-1.5">
                        {rec.eligibilityStatus === 'eligible' ? (
                          <CheckCircle2
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400"
                            aria-hidden="true"
                          />
                        ) : (
                          <AlertTriangle
                            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400"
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
                      disabled={!allDocsDone || rec.eligibilityStatus === 'ineligible'}
                      onClick={() => onSubmitRenewal(rec.scholarshipId)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-40"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      Submit Year-2 Renewal Application
                    </button>
                  </div>
                )}
              </>
            )}
          </article>
        );
      })}
    </div>
  );
};
