import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  CheckCircle2,
  FilePlus2,
  Landmark,
  Receipt,
  Sparkles,
  Upload,
  Wand2,
} from 'lucide-react';
import type {
  CollectedGapData,
  GapRequirement,
  Scholarship,
  StudentProfile,
} from '../types/edubridge';
import { analyzeScholarshipGaps } from '../core/gapEngine';
import { countWords } from '../core/sanitizer';

interface Stage3GapCollectorProps {
  profile: StudentProfile;
  selectedScholarships: Scholarship[];
  gapData: CollectedGapData;
  onChangeGapData: (updated: CollectedGapData) => void;
  onDraftEssayWithAI: (scholarship: Scholarship, req: GapRequirement) => Promise<void>;
  onDraftAllEssaysWithAI: () => Promise<void>;
  onProceedToExecution: () => void;
}

export const Stage3GapCollector: React.FC<Stage3GapCollectorProps> = ({
  profile,
  selectedScholarships,
  gapData,
  onChangeGapData,
  onDraftEssayWithAI,
  onDraftAllEssaysWithAI,
  onProceedToExecution,
}) => {
  const [draftingKey, setDraftingKey] = useState<string | null>(null);
  const [draftingAll, setDraftingAll] = useState(false);

  const analysis = analyzeScholarshipGaps(profile, selectedScholarships, gapData);

  const fillDemoGapInputs = () => {
    const updatedDocs = { ...gapData.extraDocs };
    for (const docReq of analysis.uniqueExtraDocs) {
      const key = docReq.docId || docReq.id;
      if (!updatedDocs[key]) {
        updatedDocs[key] = {
          requirementId: docReq.id,
          fileName: `sample_${key}.pdf`,
          fileSizeKB: 142,
          isMockSample: true,
          uploadedAt: new Date().toISOString(),
        };
      }
    }

    onChangeGapData({
      ...gapData,
      banking: {
        accountHolderName: profile.fullName || 'Student Applicant',
        accountNumber: '3849 2019 4412',
        // Lowercase intentionally demonstrates Stage 4 autonomous IFSC recovery!
        ifscCode: 'sbin0004192',
        bankName: 'State Bank of India',
      },
      fees: {
        annualTuitionFeeINR: '92000',
        hostelFeeINR: '36000',
        existingAidINR: '0',
      },
      institution: {
        aisheCode: 'C-14209',
        nodalOfficerEmail: 'scholarships.nodal@college.edu.in',
        enrollmentNumber: '2025EDU1042',
      },
      extraDocs: updatedDocs,
    });
  };

  const handleExtraDocFile = (
    docKey: string,
    reqId: string,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onChangeGapData({
      ...gapData,
      extraDocs: {
        ...gapData.extraDocs,
        [docKey]: {
          requirementId: reqId,
          fileName: file.name,
          fileSizeKB: Math.max(1, Math.round(file.size / 1024)),
          isMockSample: false,
          uploadedAt: new Date().toISOString(),
        },
      },
    });
  };

  const attachSampleExtraDoc = (docKey: string, reqId: string) => {
    onChangeGapData({
      ...gapData,
      extraDocs: {
        ...gapData.extraDocs,
        [docKey]: {
          requirementId: reqId,
          fileName: `sample_${docKey}.pdf`,
          fileSizeKB: 135,
          isMockSample: true,
          uploadedAt: new Date().toISOString(),
        },
      },
    });
  };

  const inputClass =
    'w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:outline-none';
  const labelClass = 'mb-1 block text-xs font-medium text-slate-300';

  if (selectedScholarships.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-8 text-center text-sm text-slate-300">
        Select at least one scholarship in Stage 2 to analyze missing items.
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Reused Vault Banner */}
      <section className="rounded-2xl border border-indigo-500/35 bg-gradient-to-br from-indigo-950/60 via-slate-900 to-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Stage 3 · Smart Gap &amp; Deduplicated Collector
            </span>
            <h2 className="mt-2 text-xl font-bold text-white">
              Only Collect Missing &amp; Scholarship-Specific Items
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              EduBridge automatically reuses your Stage 1 profile and 5 core documents across all{' '}
              <strong>{selectedScholarships.length}</strong> selected scholarships, deduplicating shared requirements like DBT bank details.
            </p>
          </div>
          <button
            type="button"
            onClick={fillDemoGapInputs}
            className="rounded-xl border border-sky-400/40 bg-sky-500/15 px-3.5 py-2 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            Quick-Fill Shared Gap Fields &amp; Docs
          </button>
        </div>

        {/* Reused items pills */}
        <div className="mt-4 flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-emerald-300">Reused Automatically:</span>
          {analysis.analyses[0]?.reusedFromStage1.map((item) => (
            <span
              key={item}
              className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] text-emerald-200"
            >
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {item}
            </span>
          ))}
        </div>

        {/* Per-scholarship readiness meters */}
        <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
          {analysis.analyses.map((a) => (
            <div
              key={a.scholarshipId}
              className="rounded-xl border border-slate-800 bg-slate-950/70 p-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-slate-100">
                  {a.scholarshipName}
                </span>
                <span
                  className={`font-bold ${
                    a.readyForExecution ? 'text-emerald-400' : 'text-amber-300'
                  }`}
                >
                  {a.completionPercent}%
                </span>
              </div>
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full rounded-full transition-all ${
                    a.readyForExecution ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                  style={{ width: `${a.completionPercent}%` }}
                />
              </div>
              <p className="mt-1 text-[11px] text-slate-400">
                {a.readyForExecution
                  ? 'All requirements ready for Stage 4 execution.'
                  : `Missing: ${a.missingItems.map((m) => m.label).join(', ')}`}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Shared Banking / DBT */}
      {analysis.needsBanking && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center justify-between border-b border-slate-800 pb-2.5">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <h3 className="text-base font-semibold text-white">
                Banking / DBT Details (Collected Once, Shared Across All)
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">
              Tip: Lowercase IFSC or spaces will be auto-recovered in Stage 4!
            </span>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="bank-holder" className={labelClass}>
                Account Holder Name *
              </label>
              <input
                id="bank-holder"
                type="text"
                value={gapData.banking.accountHolderName}
                onChange={(e) =>
                  onChangeGapData({
                    ...gapData,
                    banking: { ...gapData.banking, accountHolderName: e.target.value },
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="bank-name" className={labelClass}>
                Bank Name *
              </label>
              <input
                id="bank-name"
                type="text"
                placeholder="e.g., State Bank of India"
                value={gapData.banking.bankName}
                onChange={(e) =>
                  onChangeGapData({
                    ...gapData,
                    banking: { ...gapData.banking, bankName: e.target.value },
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="bank-acct" className={labelClass}>
                Account Number *
              </label>
              <input
                id="bank-acct"
                type="text"
                placeholder="9 to 18 digits"
                value={gapData.banking.accountNumber}
                onChange={(e) =>
                  onChangeGapData({
                    ...gapData,
                    banking: { ...gapData.banking, accountNumber: e.target.value },
                  })
                }
                className={inputClass}
              />
            </div>
            <div>
              <label htmlFor="bank-ifsc" className={labelClass}>
                IFSC Code * (11 chars, e.g., SBIN0004192)
              </label>
              <input
                id="bank-ifsc"
                type="text"
                placeholder="SBIN0004192"
                value={gapData.banking.ifscCode}
                onChange={(e) =>
                  onChangeGapData({
                    ...gapData,
                    banking: { ...gapData.banking, ifscCode: e.target.value },
                  })
                }
                className={inputClass}
              />
            </div>
          </div>
        </section>
      )}

      {/* Shared Fees & Institution Info */}
      {(analysis.needsFees || analysis.needsInstitution) && (
        <div className="grid gap-5 md:grid-cols-2">
          {analysis.needsFees && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <Receipt className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <h3 className="text-base font-semibold text-white">
                  Fee &amp; Financial Breakdown
                </h3>
              </div>
              <div className="space-y-3">
                <div>
                  <label htmlFor="fee-tuition" className={labelClass}>
                    Annual Tuition Fee (₹ INR) *
                  </label>
                  <input
                    id="fee-tuition"
                    type="number"
                    min="0"
                    placeholder="e.g., 92000"
                    value={gapData.fees.annualTuitionFeeINR}
                    onChange={(e) =>
                      onChangeGapData({
                        ...gapData,
                        fees: { ...gapData.fees, annualTuitionFeeINR: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="fee-hostel" className={labelClass}>
                      Hostel / Living Fee (₹)
                    </label>
                    <input
                      id="fee-hostel"
                      type="number"
                      min="0"
                      value={gapData.fees.hostelFeeINR}
                      onChange={(e) =>
                        onChangeGapData({
                          ...gapData,
                          fees: { ...gapData.fees, hostelFeeINR: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                  <div>
                    <label htmlFor="fee-aid" className={labelClass}>
                      Existing Aid (₹)
                    </label>
                    <input
                      id="fee-aid"
                      type="number"
                      min="0"
                      value={gapData.fees.existingAidINR}
                      onChange={(e) =>
                        onChangeGapData({
                          ...gapData,
                          fees: { ...gapData.fees, existingAidINR: e.target.value },
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>
              </div>
            </section>
          )}

          {analysis.needsInstitution && (
            <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <div className="mb-3 flex items-center gap-2 border-b border-slate-800 pb-2.5">
                <Building2 className="h-4 w-4 text-amber-400" aria-hidden="true" />
                <h3 className="text-base font-semibold text-white">
                  Institution Verification Details
                </h3>
              </div>
              <div className="space-y-3">
                <div>
                  <label htmlFor="inst-aishe" className={labelClass}>
                    AISHE / Institution Code *
                  </label>
                  <input
                    id="inst-aishe"
                    type="text"
                    placeholder="e.g., C-14209"
                    value={gapData.institution.aisheCode}
                    onChange={(e) =>
                      onChangeGapData({
                        ...gapData,
                        institution: { ...gapData.institution, aisheCode: e.target.value },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="inst-nodal" className={labelClass}>
                    Nodal Officer Email *
                  </label>
                  <input
                    id="inst-nodal"
                    type="email"
                    placeholder="nodal@college.edu.in"
                    value={gapData.institution.nodalOfficerEmail}
                    onChange={(e) =>
                      onChangeGapData({
                        ...gapData,
                        institution: {
                          ...gapData.institution,
                          nodalOfficerEmail: e.target.value,
                        },
                      })
                    }
                    className={inputClass}
                  />
                </div>
                <div>
                  <label htmlFor="inst-enroll" className={labelClass}>
                    University Enrollment / USN *
                  </label>
                  <input
                    id="inst-enroll"
                    type="text"
                    placeholder="e.g., 2025EDU1042"
                    value={gapData.institution.enrollmentNumber}
                    onChange={(e) =>
                      onChangeGapData({
                        ...gapData,
                        institution: {
                          ...gapData.institution,
                          enrollmentNumber: e.target.value,
                        },
                      })
                    }
                    className={inputClass}
                  />
                </div>
              </div>
            </section>
          )}
        </div>
      )}

      {/* Extra Scholarship-Specific Documents */}
      {analysis.uniqueExtraDocs.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-3 flex items-center gap-2 border-b border-slate-800 pb-2.5">
            <FilePlus2 className="h-4 w-4 text-purple-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-white">
              Additional Scholarship-Specific Documents
            </h3>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {analysis.uniqueExtraDocs.map((req) => {
              const docKey = req.docId || req.id;
              const uploaded = gapData.extraDocs[docKey];
              return (
                <div
                  key={docKey}
                  className={`rounded-xl border p-3.5 ${
                    uploaded
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-slate-800 bg-slate-950/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-100">{req.label}</h4>
                      <p className="text-xs text-slate-400">{req.description}</p>
                    </div>
                    {uploaded && (
                      <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                        Attached
                      </span>
                    )}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-indigo-400">
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      Upload
                      <input
                        type="file"
                        accept=".pdf,.png,.jpg,.jpeg"
                        className="sr-only"
                        onChange={(e) => handleExtraDocFile(docKey, req.id, e)}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => attachSampleExtraDoc(docKey, req.id)}
                      className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20"
                    >
                      Attach Sample
                    </button>
                  </div>
                  {uploaded && (
                    <p className="mt-2 truncate text-[11px] text-emerald-300">
                      {uploaded.fileName} ({uploaded.fileSizeKB} KB)
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* AI-Assisted Short Answers / SOPs */}
      {analysis.allEssays.length > 0 && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-indigo-400" aria-hidden="true" />
              <h3 className="text-base font-semibold text-white">
                AI-Assisted Short Answers &amp; SOPs ({analysis.allEssays.length})
              </h3>
            </div>
            <button
              type="button"
              disabled={draftingAll}
              onClick={async () => {
                setDraftingAll(true);
                try {
                  await onDraftAllEssaysWithAI();
                } finally {
                  setDraftingAll(false);
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-400/40 bg-indigo-500/20 px-3 py-1.5 text-xs font-semibold text-indigo-200 transition hover:bg-indigo-500/30 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {draftingAll ? 'Drafting All…' : 'Draft All Essays with EduBridge AI'}
            </button>
          </div>

          <div className="space-y-4">
            {analysis.allEssays.map(({ scholarship, requirement }) => {
              const key = `${scholarship.id}::${requirement.id}`;
              const entry = gapData.shortAnswers[key];
              const answer = entry?.answer || '';
              const wc = countWords(answer);
              const minW = requirement.minWords ?? 40;
              const maxW = requirement.maxWords ?? 200;
              const wordsOk = wc >= minW && wc <= maxW;

              return (
                <div
                  key={key}
                  className="rounded-xl border border-slate-800 bg-slate-950/70 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-indigo-300">
                        {scholarship.name}
                      </div>
                      <label
                        htmlFor={`essay-${key}`}
                        className="mt-0.5 block text-sm font-semibold text-white"
                      >
                        {requirement.label}
                      </label>
                      <p className="text-xs text-slate-400">{requirement.description}</p>
                    </div>
                    <button
                      type="button"
                      disabled={draftingKey === key}
                      onClick={async () => {
                        setDraftingKey(key);
                        try {
                          await onDraftEssayWithAI(scholarship, requirement);
                        } finally {
                          setDraftingKey(null);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50"
                    >
                      <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {draftingKey === key ? 'Drafting…' : 'AI Draft'}
                    </button>
                  </div>

                  <textarea
                    id={`essay-${key}`}
                    rows={4}
                    value={answer}
                    onChange={(e) =>
                      onChangeGapData({
                        ...gapData,
                        shortAnswers: {
                          ...gapData.shortAnswers,
                          [key]: {
                            scholarshipId: scholarship.id,
                            requirementId: requirement.id,
                            prompt: requirement.label,
                            answer: e.target.value,
                            aiDrafted: entry?.aiDrafted || false,
                            aiSource: entry?.aiSource,
                          },
                        },
                      })
                    }
                    placeholder={`Write ${minW}–${maxW} words or click "AI Draft" to generate a grounded response you can edit…`}
                    className="mt-3 w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-sm leading-relaxed text-slate-100 placeholder-slate-500 focus:border-indigo-400 focus:outline-none"
                  />

                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-400">
                      {entry?.aiDrafted
                        ? `Drafted via ${entry.aiSource === 'gemini' ? 'Google Gemini API' : 'EduBridge Grounded AI'} (editable)`
                        : 'Student-authored'}
                    </span>
                    <span className={wordsOk ? 'text-emerald-400' : 'text-amber-300'}>
                      {wc} words (target: {minW}–{maxW})
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <p className="text-xs text-slate-300">
          {analysis.allReady
            ? 'All scholarship-specific items are complete. Ready for autonomous portal execution!'
            : 'Complete all remaining fields & essays above to unlock autonomous portal execution.'}
        </p>
        <button
          type="button"
          disabled={!analysis.allReady}
          onClick={onProceedToExecution}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
        >
          Launch Autonomous Auto-Apply Agent
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
