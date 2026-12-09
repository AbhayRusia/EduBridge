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
  onBackToRecommendations: () => void;
}

export const Stage3GapCollector: React.FC<Stage3GapCollectorProps> = ({
  profile,
  selectedScholarships,
  gapData,
  onChangeGapData,
  onDraftEssayWithAI,
  onDraftAllEssaysWithAI,
  onProceedToExecution,
  onBackToRecommendations,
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
        // Lowercase intentionally triggers autonomous IFSC auto-recovery in execution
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
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none';
  const labelClass = 'mb-1 block text-xs font-semibold text-slate-700';

  if (selectedScholarships.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-10 text-center space-y-4">
        <p className="text-sm text-slate-600">
          Select at least one eligible scholarship in Recommendations to inspect missing fields and prepare your application checklist.
        </p>
        <button
          type="button"
          onClick={onBackToRecommendations}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
        >
          Back to Recommendations
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Already Satisfied Summary */}
      <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              Page 4 · Application Preparation &amp; Document Checklist
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F2744]">
              Prepare Missing Details Across {selectedScholarships.length} Shortlisted Scholarship(s)
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Your profile and 5 core documents are already organized here. Complete shared banking/fee/institution fields, extra documents, and editable SOP drafts once, then apply directly on each official portal.
            </p>
          </div>
          <button
            type="button"
            onClick={fillDemoGapInputs}
            className="rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] transition hover:bg-blue-100"
          >
            Quick-Fill Shared Gap Fields &amp; Docs
          </button>
        </div>

        {/* Already Satisfied from Onboarding */}
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3.5 text-xs text-emerald-900">
          <div className="font-semibold text-emerald-900">
            Already Satisfied from Onboarding Vault:
          </div>
          <p className="mt-1 text-emerald-800">
            {(analysis.analyses[0]?.reusedFromStage1 || []).join(' · ')}
          </p>
        </div>

        {/* Per-scholarship readiness meters */}
        <div className="grid gap-3 sm:grid-cols-2">
          {analysis.analyses.map((a) => (
            <div
              key={a.scholarshipId}
              className="rounded-lg border border-slate-200 bg-slate-50 p-3.5"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-[#0F2744]">
                  {a.scholarshipName}
                </span>
                <span
                  className={`font-mono font-bold tabular-nums ${
                    a.readyForExecution ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {a.completionPercent}%
                </span>
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all ${
                    a.readyForExecution ? 'bg-emerald-600' : 'bg-amber-500'
                  }`}
                  style={{ width: `${a.completionPercent}%` }}
                />
              </div>
              <p className="mt-1.5 text-xs text-slate-600">
                {a.readyForExecution
                  ? 'All required fields & documents satisfied.'
                  : `Missing: ${a.missingItems.map((m) => m.label).join(', ')}`}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Shared Banking / DBT */}
      {analysis.needsBanking && (
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Landmark className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#0F2744]">
                Banking / DBT Details (Collected Once, Shared Across All)
              </h2>
            </div>
            <span className="text-xs text-slate-500">
              Lowercase IFSC or spaces are formatted automatically in your prep summary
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
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                <Receipt className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0F2744]">
                  Fee &amp; Financial Breakdown
                </h2>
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
            <section className="rounded-xl border border-slate-200 bg-white p-6">
              <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
                <Building2 className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0F2744]">
                  Institution Verification Details
                </h2>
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
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex items-center gap-2 border-b border-slate-100 pb-3">
            <FilePlus2 className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
            <h2 className="text-base font-bold text-[#0F2744]">
              Additional Scholarship-Specific Documents
            </h2>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {analysis.uniqueExtraDocs.map((req) => {
              const docKey = req.docId || req.id;
              const uploaded = gapData.extraDocs[docKey];
              return (
                <div
                  key={docKey}
                  className={`rounded-xl border p-4 ${
                    uploaded
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F2744]">{req.label}</h3>
                      <p className="text-xs text-slate-600">{req.description}</p>
                    </div>
                    {uploaded && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Attached
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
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
                      className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
                    >
                      Attach Sample
                    </button>
                  </div>
                  {uploaded && (
                    <p className="mt-2 truncate font-mono text-[11px] text-emerald-800">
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
        <section className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <Wand2 className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              <h2 className="text-base font-bold text-[#0F2744]">
                AI-Drafted Short Answers &amp; SOPs ({analysis.allEssays.length})
              </h2>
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] transition hover:bg-blue-100 disabled:opacity-50"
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
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-semibold text-[#1D4ED8]">
                        {scholarship.name}
                      </div>
                      <label
                        htmlFor={`essay-${key}`}
                        className="mt-0.5 block text-sm font-bold text-[#0F2744]"
                      >
                        {requirement.label}
                      </label>
                      <p className="text-xs text-slate-600">{requirement.description}</p>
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
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-50 disabled:opacity-50"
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
                    placeholder={`Write ${minW}–${maxW} words or click "AI Draft" to generate an editable response grounded in your profile…`}
                    className="mt-3 w-full rounded-lg border border-slate-300 bg-white p-3 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none"
                  />

                  <div className="mt-1.5 flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      {entry?.aiDrafted
                        ? `Drafted via ${entry.aiSource === 'gemini' ? 'Google Gemini API' : 'EduBridge Grounded AI'} (editable)`
                        : 'Student-authored'}
                    </span>
                    <span className={`font-mono tabular-nums ${wordsOk ? 'text-emerald-700 font-semibold' : 'text-amber-700'}`}>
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
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <p className="text-xs text-slate-600">
          {analysis.allReady
            ? 'All preparation fields and SOP drafts are ready. Review your formatted summary and open official scholarship portals next.'
            : 'Complete all remaining fields, extra docs, and essays above to review your prepared application pack and official portal links.'}
        </p>
        <button
          type="button"
          disabled={!analysis.allReady}
          onClick={onProceedToExecution}
          className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
        >
          Review Prepared Packs &amp; Official Portals
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
