import React, { useState } from 'react';
import {
  CheckCircle2,
  FileCheck2,
  GraduationCap,
  ShieldCheck,
  Sparkles,
  Upload,
  User,
} from 'lucide-react';
import type {
  EducationLevel,
  OnboardingDocSlot,
  OnboardingDocument,
  ScholarshipCategory,
  SocialCategory,
  SpecialTag,
  StudentProfile,
} from '../types/edubridge';
import { validateOnboardingProfile } from '../core/sanitizer';
import { SAMPLE_PROFILES } from '../data/sampleProfiles';

interface Stage1OnboardingProps {
  profile: StudentProfile;
  onChangeProfile: (updated: StudentProfile) => void;
  onLoadSample: (presetId: string) => void;
  onProceedToMatching: () => void;
  isMatching: boolean;
}

const INDIAN_STATES = [
  'Andhra Pradesh',
  'Assam',
  'Bihar',
  'Delhi',
  'Gujarat',
  'Haryana',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Tamil Nadu',
  'Telangana',
  'Uttar Pradesh',
  'West Bengal',
];

const SPECIAL_TAG_OPTIONS: SpecialTag[] = [
  'First-Generation Student',
  'Single Girl Child',
  'Merit Ranker',
  'Sports Quota',
  'Rural Background',
  'Women in STEM',
];

const SCHOLARSHIP_TYPE_OPTIONS: ScholarshipCategory[] = [
  'Merit-Based',
  'Need-Based',
  'State/Government',
  'Private/Corporate',
  'Specialized Grant',
];

const DOC_SLOTS: Array<{
  slot: OnboardingDocSlot;
  title: string;
  options: string[];
  requiredNote: string;
  sampleName: string;
}> = [
  {
    slot: 'identity',
    title: 'Identity Proof (any one)',
    options: ['Aadhaar Card', 'Voter ID', 'PAN Card'],
    requiredNote: 'Required for KYC & DBT matching',
    sampleName: 'sample_aadhaar_verified.pdf',
  },
  {
    slot: 'academic',
    title: 'Academic Proof (any one)',
    options: ['Previous Year Marksheet', 'College/School ID Card', 'Bonafide Certificate'],
    requiredNote: 'Required for score & enrollment check',
    sampleName: 'sample_academic_marksheet.pdf',
  },
  {
    slot: 'category',
    title: 'Category Certificate (if applicable)',
    options: ['OBC-NCL Certificate', 'EWS Certificate', 'SC Certificate', 'ST Certificate'],
    requiredNote: 'Required for OBC / EWS / SC / ST',
    sampleName: 'sample_category_cert.pdf',
  },
  {
    slot: 'income',
    title: 'Income Certificate',
    options: ['Family Income Certificate', 'Tehsildar Income Proof'],
    requiredNote: 'Required for need & fee-waiver grants',
    sampleName: 'sample_income_certificate.pdf',
  },
  {
    slot: 'domicile',
    title: 'Domicile Certificate',
    options: ['Domicile Certificate', 'Permanent Residence Proof'],
    requiredNote: 'Unlocks home-state scholarships',
    sampleName: 'sample_domicile_certificate.pdf',
  },
];

export const Stage1Onboarding: React.FC<Stage1OnboardingProps> = ({
  profile,
  onChangeProfile,
  onLoadSample,
  onProceedToMatching,
  isMatching,
}) => {
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [docSubTypes, setDocSubTypes] = useState<Record<OnboardingDocSlot, string>>({
    identity: profile.documents.identity?.docType || 'Aadhaar Card',
    academic: profile.documents.academic?.docType || 'Previous Year Marksheet',
    category: profile.documents.category?.docType || 'OBC-NCL Certificate',
    income: profile.documents.income?.docType || 'Family Income Certificate',
    domicile: profile.documents.domicile?.docType || 'Domicile Certificate',
  });

  const updateField = <K extends keyof StudentProfile>(field: K, value: StudentProfile[K]) => {
    onChangeProfile({ ...profile, [field]: value });
    if (errors[field as string]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field as string];
        return next;
      });
    }
  };

  const toggleSpecialTag = (tag: SpecialTag) => {
    const exists = profile.specialTags.includes(tag);
    updateField(
      'specialTags',
      exists ? profile.specialTags.filter((t) => t !== tag) : [...profile.specialTags, tag]
    );
  };

  const togglePreferredType = (cat: ScholarshipCategory) => {
    const exists = profile.preferredTypes.includes(cat);
    updateField(
      'preferredTypes',
      exists ? profile.preferredTypes.filter((c) => c !== cat) : [...profile.preferredTypes, cat]
    );
  };

  const attachDocument = (
    slot: OnboardingDocSlot,
    fileName: string,
    fileSizeKB: number,
    mimeType: string,
    isMockSample: boolean
  ) => {
    const doc: OnboardingDocument = {
      slot,
      docType: docSubTypes[slot],
      fileName,
      fileSizeKB: Math.max(1, fileSizeKB),
      mimeType,
      isMockSample,
      verified: true,
      uploadedAt: new Date().toISOString(),
    };
    updateField('documents', { ...profile.documents, [slot]: doc });
  };

  const handleRealFileUpload = (slot: OnboardingDocSlot, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKB = Math.round(file.size / 1024) || 12;
    attachDocument(slot, file.name, sizeKB, file.type || 'application/pdf', false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateOnboardingProfile(profile);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }
    setErrors({});
    onProceedToMatching();
  };

  const inputClass =
    'w-full rounded-xl border border-slate-700 bg-slate-950/90 px-3 py-2 text-sm text-slate-100 placeholder-slate-500 transition focus:border-indigo-400 focus:outline-none';
  const labelClass = 'mb-1 block text-xs font-medium text-slate-300';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Intro & Sample Loader */}
      <section className="rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-950/60 via-slate-900 to-slate-900 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-2.5 py-0.5 text-xs font-semibold text-indigo-300">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Stage 1 · Single-Profile Vault
            </span>
            <h2 className="mt-2 text-xl font-bold text-white">
              Enter Your Student Profile Once — Reuse Everywhere
            </h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-300">
              Unlike listing portals that force repetitive form filling, EduBridge captures your verified academic, socio-economic, and document profile once and uses it autonomously across all scholarships.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {SAMPLE_PROFILES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setErrors({});
                  onLoadSample(preset.id);
                }}
                className="rounded-xl border border-indigo-400/40 bg-indigo-500/15 px-3 py-2 text-left text-xs font-medium text-indigo-200 transition hover:bg-indigo-500/25"
              >
                <div className="font-semibold">{preset.label}</div>
                <div className="text-[11px] text-indigo-300/80">{preset.tagline}</div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* 1. Personal & Contact Details */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-800 pb-3">
          <User className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          <h3 className="text-base font-semibold text-white">1. Personal &amp; Contact Details</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="fullName" className={labelClass}>
              Full Name *
            </label>
            <input
              id="fullName"
              type="text"
              value={profile.fullName}
              onChange={(e) => updateField('fullName', e.target.value)}
              aria-invalid={Boolean(errors.fullName)}
              aria-describedby={errors.fullName ? 'err-fullName' : undefined}
              placeholder="e.g., Aarav Sharma"
              className={inputClass}
            />
            {errors.fullName && (
              <p id="err-fullName" className="mt-1 text-xs text-rose-400">
                {errors.fullName}
              </p>
            )}
          </div>

          <div>
            <label htmlFor="dateOfBirth" className={labelClass}>
              Date of Birth *
            </label>
            <input
              id="dateOfBirth"
              type="date"
              value={profile.dateOfBirth}
              onChange={(e) => updateField('dateOfBirth', e.target.value)}
              aria-invalid={Boolean(errors.dateOfBirth)}
              className={inputClass}
            />
            {errors.dateOfBirth && (
              <p className="mt-1 text-xs text-rose-400">{errors.dateOfBirth}</p>
            )}
          </div>

          <div>
            <label htmlFor="gender" className={labelClass}>
              Gender *
            </label>
            <select
              id="gender"
              value={profile.gender}
              onChange={(e) =>
                updateField('gender', e.target.value as StudentProfile['gender'])
              }
              className={inputClass}
            >
              <option value="Female">Female</option>
              <option value="Male">Male</option>
              <option value="Non-Binary">Non-Binary</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>

          <div>
            <label htmlFor="email" className={labelClass}>
              Email Address *
            </label>
            <input
              id="email"
              type="email"
              value={profile.email}
              onChange={(e) => updateField('email', e.target.value)}
              aria-invalid={Boolean(errors.email)}
              placeholder="student@college.edu.in"
              className={inputClass}
            />
            {errors.email && <p className="mt-1 text-xs text-rose-400">{errors.email}</p>}
          </div>

          <div>
            <label htmlFor="phone" className={labelClass}>
              Phone Number *
            </label>
            <input
              id="phone"
              type="tel"
              value={profile.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              aria-invalid={Boolean(errors.phone)}
              placeholder="+91 98765 43210"
              className={inputClass}
            />
            {errors.phone && <p className="mt-1 text-xs text-rose-400">{errors.phone}</p>}
          </div>

          <div>
            <label htmlFor="currentCity" className={labelClass}>
              Current City / District *
            </label>
            <input
              id="currentCity"
              type="text"
              value={profile.currentCity}
              onChange={(e) => updateField('currentCity', e.target.value)}
              aria-invalid={Boolean(errors.currentCity)}
              placeholder="e.g., Bengaluru"
              className={inputClass}
            />
            {errors.currentCity && (
              <p className="mt-1 text-xs text-rose-400">{errors.currentCity}</p>
            )}
          </div>

          <div>
            <label htmlFor="currentState" className={labelClass}>
              Current Studying State
            </label>
            <select
              id="currentState"
              value={profile.currentState}
              onChange={(e) => updateField('currentState', e.target.value)}
              className={inputClass}
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="domicileState" className={labelClass}>
              Permanent / Home Domicile State *
            </label>
            <select
              id="domicileState"
              value={profile.domicileState}
              onChange={(e) => updateField('domicileState', e.target.value)}
              className={inputClass}
            >
              {INDIAN_STATES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* 2. Academic Background */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-800 pb-3">
          <GraduationCap className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <h3 className="text-base font-semibold text-white">2. Academic Background</h3>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label htmlFor="educationLevel" className={labelClass}>
              Education Level
            </label>
            <select
              id="educationLevel"
              value={profile.educationLevel}
              onChange={(e) =>
                updateField('educationLevel', e.target.value as EducationLevel)
              }
              className={inputClass}
            >
              <option value="High School">High School (Class 11–12)</option>
              <option value="Diploma/ITI">Diploma / ITI</option>
              <option value="Undergraduate">Undergraduate (B.Tech / B.Sc / B.A)</option>
              <option value="Postgraduate">Postgraduate (M.Tech / M.Sc / MBA)</option>
            </select>
          </div>

          <div>
            <label htmlFor="degreeProgram" className={labelClass}>
              Course / Degree Program *
            </label>
            <input
              id="degreeProgram"
              type="text"
              value={profile.degreeProgram}
              onChange={(e) => updateField('degreeProgram', e.target.value)}
              placeholder="e.g., B.Tech"
              className={inputClass}
            />
            {errors.degreeProgram && (
              <p className="mt-1 text-xs text-rose-400">{errors.degreeProgram}</p>
            )}
          </div>

          <div>
            <label htmlFor="branchStream" className={labelClass}>
              Branch / Stream
            </label>
            <input
              id="branchStream"
              type="text"
              value={profile.branchStream}
              onChange={(e) => updateField('branchStream', e.target.value)}
              placeholder="e.g., Computer Science & Engineering"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="currentYearOrSem" className={labelClass}>
              Current Year / Semester
            </label>
            <input
              id="currentYearOrSem"
              type="text"
              value={profile.currentYearOrSem}
              onChange={(e) => updateField('currentYearOrSem', e.target.value)}
              placeholder="e.g., 2nd Year / Semester 4"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="expectedGraduationYear" className={labelClass}>
              Expected Graduation Year
            </label>
            <input
              id="expectedGraduationYear"
              type="text"
              value={profile.expectedGraduationYear}
              onChange={(e) => updateField('expectedGraduationYear', e.target.value)}
              placeholder="2028"
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="institutionType" className={labelClass}>
              Institution Type
            </label>
            <select
              id="institutionType"
              value={profile.institutionType}
              onChange={(e) =>
                updateField(
                  'institutionType',
                  e.target.value as StudentProfile['institutionType']
                )
              }
              className={inputClass}
            >
              <option value="Government">Government</option>
              <option value="Government-Aided">Government-Aided</option>
              <option value="Autonomous">Autonomous</option>
              <option value="Private University">Private University</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="institutionName" className={labelClass}>
              Institution Name *
            </label>
            <input
              id="institutionName"
              type="text"
              value={profile.institutionName}
              onChange={(e) => updateField('institutionName', e.target.value)}
              placeholder="Full recognized college / university name"
              className={inputClass}
            />
            {errors.institutionName && (
              <p className="mt-1 text-xs text-rose-400">{errors.institutionName}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label htmlFor="scoreType" className={labelClass}>
                Score Format
              </label>
              <select
                id="scoreType"
                value={profile.scoreType}
                onChange={(e) =>
                  updateField('scoreType', e.target.value as 'CGPA' | 'Percentage')
                }
                className={inputClass}
              >
                <option value="CGPA">CGPA (out of 10)</option>
                <option value="Percentage">Percentage (%)</option>
              </select>
            </div>
            <div>
              <label htmlFor="scoreValue" className={labelClass}>
                Score Value *
              </label>
              <input
                id="scoreValue"
                type="number"
                step="0.01"
                value={profile.scoreValue}
                onChange={(e) => updateField('scoreValue', Number(e.target.value))}
                className={inputClass}
              />
            </div>
            {errors.scoreValue && (
              <p className="col-span-2 text-xs text-rose-400">{errors.scoreValue}</p>
            )}
          </div>
        </div>
      </section>

      {/* 3. Socio-Economic, Eligibility & Preferences */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex items-center gap-2 border-b border-slate-800 pb-3">
          <ShieldCheck className="h-4 w-4 text-amber-400" aria-hidden="true" />
          <h3 className="text-base font-semibold text-white">
            3. Socio-Economic Criteria &amp; Autonomous Preferences
          </h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label htmlFor="category" className={labelClass}>
              Social Category
            </label>
            <select
              id="category"
              value={profile.category}
              onChange={(e) => updateField('category', e.target.value as SocialCategory)}
              className={inputClass}
            >
              <option value="General">General</option>
              <option value="OBC">OBC</option>
              <option value="EWS">EWS</option>
              <option value="SC">SC</option>
              <option value="ST">ST</option>
            </select>
          </div>

          <div>
            <label htmlFor="annualFamilyIncomeLPA" className={labelClass}>
              Annual Family Income (₹ LPA)
            </label>
            <input
              id="annualFamilyIncomeLPA"
              type="number"
              step="0.1"
              min="0"
              value={profile.annualFamilyIncomeLPA}
              onChange={(e) =>
                updateField('annualFamilyIncomeLPA', Number(e.target.value))
              }
              className={inputClass}
            />
          </div>

          <div>
            <label htmlFor="maxAutoApplyCount" className={labelClass}>
              Agent Batch Limit (Max Scholarships)
            </label>
            <select
              id="maxAutoApplyCount"
              value={profile.maxAutoApplyCount}
              onChange={(e) => updateField('maxAutoApplyCount', Number(e.target.value))}
              className={inputClass}
            >
              {[3, 4, 6, 8, 12, 25].map((n) => (
                <option key={n} value={n}>
                  {n === 25 ? 'All eligible (up to 25)' : `Up to ${n} optimal scholarships`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end pb-1">
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-700 bg-slate-950/70 px-3 py-2 text-xs font-medium text-slate-200">
              <input
                type="checkbox"
                checked={profile.pwdStatus}
                onChange={(e) => updateField('pwdStatus', e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 text-indigo-500"
              />
              Benchmark PwD Applicant
            </label>
          </div>
        </div>

        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div>
            <span className={labelClass}>Special Eligibility Criteria Tags</span>
            <div className="flex flex-wrap gap-2">
              {SPECIAL_TAG_OPTIONS.map((tag) => {
                const active = profile.specialTags.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    aria-pressed={active}
                    onClick={() => toggleSpecialTag(tag)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    {tag}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <span className={labelClass}>Preferred Scholarship Tracks</span>
            <div className="flex flex-wrap gap-2">
              {SCHOLARSHIP_TYPE_OPTIONS.map((cat) => {
                const active = profile.preferredTypes.includes(cat);
                return (
                  <button
                    key={cat}
                    type="button"
                    aria-pressed={active}
                    onClick={() => togglePreferredType(cat)}
                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                      active
                        ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                        : 'border-slate-700 bg-slate-950 text-slate-400 hover:border-slate-600'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* 4. Core Onboarding Documents Vault */}
      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <FileCheck2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <h3 className="text-base font-semibold text-white">
              4. Core Document Vault (Upload Real File or Attach Sample)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => {
              const now = new Date().toISOString();
              const nextDocs = { ...profile.documents };
              for (const s of DOC_SLOTS) {
                if (!nextDocs[s.slot]) {
                  nextDocs[s.slot] = {
                    slot: s.slot,
                    docType: docSubTypes[s.slot],
                    fileName: s.sampleName,
                    fileSizeKB: 175,
                    mimeType: 'application/pdf',
                    isMockSample: true,
                    verified: true,
                    uploadedAt: now,
                  };
                }
              }
              updateField('documents', nextDocs);
            }}
            className="rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25"
          >
            Attach All Sample Core Docs
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          {DOC_SLOTS.map((slotInfo) => {
            const uploaded = profile.documents[slotInfo.slot];
            const isOptionalCategory =
              slotInfo.slot === 'category' && profile.category === 'General';
            return (
              <div
                key={slotInfo.slot}
                className={`rounded-xl border p-3.5 transition ${
                  uploaded
                    ? 'border-emerald-500/40 bg-emerald-950/20'
                    : 'border-slate-800 bg-slate-950/60'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-semibold text-slate-100">
                      {slotInfo.title}{' '}
                      {isOptionalCategory && (
                        <span className="text-xs font-normal text-slate-400">(Optional)</span>
                      )}
                    </h4>
                    <p className="text-xs text-slate-400">{slotInfo.requiredNote}</p>
                  </div>
                  {uploaded && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      Ready
                    </span>
                  )}
                </div>

                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  <select
                    aria-label={`${slotInfo.title} type`}
                    value={docSubTypes[slotInfo.slot]}
                    onChange={(e) =>
                      setDocSubTypes((prev) => ({
                        ...prev,
                        [slotInfo.slot]: e.target.value,
                      }))
                    }
                    className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs text-slate-200"
                  >
                    {slotInfo.options.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-indigo-400">
                    <Upload className="h-3 w-3" aria-hidden="true" />
                    Upload File
                    <input
                      type="file"
                      accept=".pdf,.png,.jpg,.jpeg"
                      className="sr-only"
                      onChange={(e) => handleRealFileUpload(slotInfo.slot, e)}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      attachDocument(
                        slotInfo.slot,
                        slotInfo.sampleName,
                        180,
                        'application/pdf',
                        true
                      )
                    }
                    className="rounded-lg border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-300 hover:bg-indigo-500/20"
                  >
                    Use Sample
                  </button>
                </div>

                {uploaded && (
                  <p className="mt-2 truncate text-[11px] text-emerald-300/90">
                    Attached: {uploaded.fileName} ({uploaded.fileSizeKB} KB
                    {uploaded.isMockSample ? ' · Demo Sample' : ' · Uploaded'})
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {(errors.docIdentity ||
          errors.docAcademic ||
          errors.docIncome ||
          errors.docDomicile ||
          errors.docCategory) && (
          <div
            role="alert"
            className="mt-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-3 text-xs text-rose-300"
          >
            {[
              errors.docIdentity,
              errors.docAcademic,
              errors.docIncome,
              errors.docDomicile,
              errors.docCategory,
            ]
              .filter(Boolean)
              .join(' ')}
          </div>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/80 p-4">
        <p className="text-xs text-slate-300">
          Your profile is validated locally and never leaves the sandboxed demo without approval.
        </p>
        <button
          type="submit"
          disabled={isMatching}
          className="inline-flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-600/25 transition hover:bg-indigo-500 disabled:opacity-50"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {isMatching ? 'Running Matching Agent…' : 'Save Profile & Run Autonomous Matching'}
        </button>
      </div>
    </form>
  );
};
