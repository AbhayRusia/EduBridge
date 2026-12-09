import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  GraduationCap,
  Lock,
  Save,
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
  StudentAccountSession,
  StudentProfile,
} from '../types/edubridge';
import { validateOnboardingProfile, validateOnboardingStep } from '../core/sanitizer';
import { SAMPLE_PROFILES } from '../data/sampleProfiles';

interface Stage1OnboardingProps {
  profile: StudentProfile;
  session: StudentAccountSession | null;
  onChangeProfile: (updated: StudentProfile) => void;
  onLoadSample: (presetId: string) => void;
  onDemoQuickLogin: (presetId: string) => Promise<void>;
  onSaveStep?: (
    stepNum: 1 | 2 | 3,
    updatedProfile: StudentProfile,
    password?: string
  ) => Promise<{ syncedToAccount: boolean }>;
  onRegisterAndMatch: (password?: string) => Promise<void>;
  isMatching: boolean;
  authError?: string | null;
}

const INDIAN_STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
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
    requiredNote: 'Required for KYC and DBT beneficiary matching',
    sampleName: 'sample_aadhaar_verified.pdf',
  },
  {
    slot: 'academic',
    title: 'Academic Proof (any one)',
    options: ['Previous Year Marksheet', 'College/School ID Card', 'Bonafide Certificate'],
    requiredNote: 'Required for marks and current enrollment verification',
    sampleName: 'sample_academic_marksheet.pdf',
  },
  {
    slot: 'category',
    title: 'Category Certificate (if applicable)',
    options: ['OBC-NCL Certificate', 'EWS Certificate', 'SC Certificate', 'ST Certificate'],
    requiredNote: 'Required for OBC / EWS / SC / ST quota schemes',
    sampleName: 'sample_category_cert.pdf',
  },
  {
    slot: 'income',
    title: 'Income Certificate',
    options: ['Family Income Certificate', 'Tehsildar Income Proof'],
    requiredNote: 'Required for need-based and fee-waiver scholarships',
    sampleName: 'sample_income_certificate.pdf',
  },
  {
    slot: 'domicile',
    title: 'Domicile Certificate',
    options: ['Domicile Certificate', 'Permanent Residence Proof'],
    requiredNote: 'Required for state domicile scholarship verification',
    sampleName: 'sample_domicile_certificate.pdf',
  },
];

const STEPS = [
  { num: 1, title: 'Account & Personal', Icon: User },
  { num: 2, title: 'Academic, Category & Preferences', Icon: GraduationCap },
  { num: 3, title: '5 Core Document Cards', Icon: FileCheck2 },
] as const;

function getInitialResumeStep(completed: Array<1 | 2 | 3>): 1 | 2 | 3 {
  if (!completed.includes(1)) return 1;
  if (!completed.includes(2)) return 2;
  if (!completed.includes(3)) return 3;
  return 1;
}

export const Stage1Onboarding: React.FC<Stage1OnboardingProps> = ({
  profile,
  session,
  onChangeProfile,
  onLoadSample,
  onDemoQuickLogin,
  onSaveStep,
  onRegisterAndMatch,
  isMatching,
  authError,
}) => {
  const completedSteps = profile.onboardingCompletedSteps ?? [];
  const [step, setStep] = useState<1 | 2 | 3>(() => getInitialResumeStep(completedSteps));
  const userChangedStepRef = useRef(false);
  const lastRestoredSessionIdRef = useRef<string | null>(session?.student.id ?? null);

  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSavingStep, setIsSavingStep] = useState<1 | 2 | 3 | null>(null);
  const [stepSaveFeedback, setStepSaveFeedback] = useState<{
    step: 1 | 2 | 3;
    message: string;
  } | null>(null);
  const [stepSaveError, setStepSaveError] = useState<string | null>(null);

  const [docSubTypes, setDocSubTypes] = useState<Record<OnboardingDocSlot, string>>({
    identity: profile.documents.identity?.docType || 'Aadhaar Card',
    academic: profile.documents.academic?.docType || 'Previous Year Marksheet',
    category: profile.documents.category?.docType || 'OBC-NCL Certificate',
    income: profile.documents.income?.docType || 'Family Income Certificate',
    domicile: profile.documents.domicile?.docType || 'Domicile Certificate',
  });

  // When an authenticated session is restored asynchronously on page reload, resume at next incomplete step
  useEffect(() => {
    const currentId = session?.student.id ?? null;
    if (currentId && currentId !== lastRestoredSessionIdRef.current) {
      lastRestoredSessionIdRef.current = currentId;
      if (!userChangedStepRef.current) {
        setStep(getInitialResumeStep(profile.onboardingCompletedSteps ?? []));
      }
    }
  }, [session?.student.id, profile.onboardingCompletedSteps]);

  const selectStep = (nextStep: 1 | 2 | 3) => {
    userChangedStepRef.current = true;
    setStepSaveError(null);
    setStep(nextStep);
  };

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
    setErrors((prev) => {
      const next = { ...prev };
      delete next.docIdentity;
      delete next.docAcademic;
      delete next.docCategory;
      delete next.docIncome;
      delete next.docDomicile;
      return next;
    });
  };

  const handleRealFileUpload = (slot: OnboardingDocSlot, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKB = Math.round(file.size / 1024) || 12;
    attachDocument(slot, file.name, sizeKB, file.type || 'application/pdf', false);
  };

  const handleSaveCurrentStep = async (stepNum: 1 | 2 | 3) => {
    setStepSaveError(null);
    setStepSaveFeedback(null);
    const stepValidation = validateOnboardingStep(profile, stepNum);
    const nextErrors = { ...stepValidation.errors };
    if (stepNum === 1 && !session && password.trim().length < 6) {
      nextErrors.password = 'Create a password (at least 6 characters) to save Step 1.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...nextErrors }));
      return;
    }

    setErrors({});
    const nextCompleted = Array.from(new Set<1 | 2 | 3>([...completedSteps, stepNum])).sort(
      (a, b) => a - b
    );
    const updatedProfile: StudentProfile = {
      ...profile,
      onboardingCompletedSteps: nextCompleted,
    };

    if (!onSaveStep) {
      onChangeProfile(updatedProfile);
      setStepSaveFeedback({
        step: stepNum,
        message: `Step ${stepNum} saved and marked completed.`,
      });
      return;
    }

    setIsSavingStep(stepNum);
    try {
      const result = await onSaveStep(
        stepNum,
        updatedProfile,
        stepNum === 1 && !session ? password : undefined
      );
      setStepSaveFeedback({
        step: stepNum,
        message: result.syncedToAccount
          ? `Step ${stepNum} saved to your account and marked completed.`
          : `Step ${stepNum} saved locally. Complete & save Step 1 to sync to your account.`,
      });
    } catch (err) {
      setStepSaveError(err instanceof Error ? err.message : `Unable to save Step ${stepNum}.`);
    } finally {
      setIsSavingStep(null);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateOnboardingProfile(profile);
    const nextErrors = { ...validation.errors };
    if (!session && password.trim().length < 6) {
      nextErrors.password = 'Create a password (at least 6 characters) for your student account.';
    }
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      if (nextErrors.fullName || nextErrors.email || nextErrors.password || nextErrors.phone || nextErrors.dateOfBirth || nextErrors.currentCity) {
        selectStep(1);
      } else if (nextErrors.institutionName || nextErrors.degreeProgram || nextErrors.scoreValue) {
        selectStep(2);
      } else {
        selectStep(3);
      }
      return;
    }
    setErrors({});
    await onRegisterAndMatch(session ? undefined : password);
  };

  const inputClass =
    'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 transition focus:border-[#1D4ED8] focus:outline-none';
  const labelClass = 'mb-1 block text-xs font-semibold text-slate-700';

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {/* Header & Evaluator Auto-Fill Bar */}
      <section className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
              Page 2 · Student Onboarding &amp; Core Document Vault
            </p>
            <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[#0F2744]">
              {session ? 'Update Your Student Profile Vault' : 'Register Once — Reuse Across Every Scholarship'}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Complete your credentials, academic scores, category &amp; income profile, and 5 reusable documents once. EduBridge automatically evaluates eligibility across verified schemes.
            </p>
          </div>

          <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3.5">
            <div className="text-xs font-semibold text-[#0F2744]">
              Evaluator Helpers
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
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-[#1D4ED8] hover:text-[#1D4ED8]"
                >
                  Auto-Fill {preset.profile.fullName.split(' ')[0]}
                </button>
              ))}
              <button
                type="button"
                disabled={isMatching}
                onClick={() => void onDemoQuickLogin(SAMPLE_PROFILES[0].id)}
                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Demo Quick-Login
              </button>
            </div>
          </div>
        </div>

        {/* Multi-Step Progress Switcher */}
        <nav aria-label="Registration steps" className="mt-6 border-t border-slate-100 pt-4">
          <ol className="grid gap-2 sm:grid-cols-3">
            {STEPS.map(({ num, title, Icon }) => {
              const active = step === num;
              const completed = completedSteps.includes(num);
              return (
                <li key={num}>
                  <button
                    type="button"
                    aria-current={active ? 'step' : undefined}
                    onClick={() => selectStep(num)}
                    className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                      active
                        ? 'border-[#1D4ED8] bg-blue-50 text-[#0F2744]'
                        : completed
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      {completed ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                      ) : (
                        <Icon className="h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
                      )}
                      <span>
                        Step {num}: {title}
                      </span>
                    </span>
                    {completed && (
                      <span className="shrink-0 text-[11px] font-semibold text-emerald-700">
                        Completed
                      </span>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>
      </section>

      {(authError || stepSaveError) && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
        >
          {stepSaveError || authError}
        </div>
      )}

      {stepSaveFeedback && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
          <span>{stepSaveFeedback.message}</span>
        </div>
      )}

      {/* Step 1: Credentials, Personal & Contact */}
      {step === 1 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-[#0F2744]">1. Account Credentials &amp; Personal Info</h2>
            <p className="text-xs text-slate-500">
              {session
                ? `Signed in as ${session.student.email}`
                : 'Your email and password let you return later to track interviews and renewals.'}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label htmlFor="email" className={labelClass}>
                Email Address *
              </label>
              <input
                id="email"
                type="email"
                disabled={Boolean(session)}
                value={profile.email}
                onChange={(e) => updateField('email', e.target.value)}
                aria-invalid={Boolean(errors.email)}
                placeholder="student@college.edu.in"
                className={`${inputClass} ${session ? 'bg-slate-100 text-slate-500' : ''}`}
              />
              {errors.email && <p className="mt-1 text-xs text-rose-600">{errors.email}</p>}
            </div>

            {!session && (
              <div>
                <label htmlFor="password" className={labelClass}>
                  Account Password * (min 6 chars)
                </label>
                <div className="relative">
                  <Lock
                    className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="password"
                    type="password"
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errors.password) {
                        setErrors((prev) => {
                          const next = { ...prev };
                          delete next.password;
                          return next;
                        });
                      }
                    }}
                    aria-invalid={Boolean(errors.password)}
                    placeholder="Choose a password"
                    className={`${inputClass} pl-9`}
                  />
                </div>
                {errors.password && <p className="mt-1 text-xs text-rose-600">{errors.password}</p>}
              </div>
            )}

            <div>
              <label htmlFor="fullName" className={labelClass}>
                Full Name (as on Aadhaar) *
              </label>
              <input
                id="fullName"
                type="text"
                value={profile.fullName}
                onChange={(e) => updateField('fullName', e.target.value)}
                aria-invalid={Boolean(errors.fullName)}
                placeholder="e.g., Aarav Sharma"
                className={inputClass}
              />
              {errors.fullName && <p className="mt-1 text-xs text-rose-600">{errors.fullName}</p>}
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
                <p className="mt-1 text-xs text-rose-600">{errors.dateOfBirth}</p>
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
              {errors.phone && <p className="mt-1 text-xs text-rose-600">{errors.phone}</p>}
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
                <p className="mt-1 text-xs text-rose-600">{errors.currentCity}</p>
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <div className="text-xs font-medium text-emerald-700">
              {completedSteps.includes(1) ? '✓ Step 1 completed & saved' : ''}
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isSavingStep === 1}
                onClick={() => void handleSaveCurrentStep(1)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {isSavingStep === 1 ? 'Saving Step 1…' : 'Save Step 1'}
              </button>
              <button
                type="button"
                onClick={() => selectStep(2)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Next: Academic &amp; Category
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Step 2: Academic, Category, Income & Preferences */}
      {step === 2 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-[#0F2744]">
              2. Academic Background, Income &amp; Preferences
            </h2>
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
                <p className="mt-1 text-xs text-rose-600">{errors.degreeProgram}</p>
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
                <p className="mt-1 text-xs text-rose-600">{errors.institutionName}</p>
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
                  <option value="CGPA">CGPA (/10)</option>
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
                <p className="col-span-2 text-xs text-rose-600">{errors.scoreValue}</p>
              )}
            </div>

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
                Agent Batch Limit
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
          </div>

          <div className="grid gap-4 border-t border-slate-100 pt-4 md:grid-cols-2">
            <div>
              <span className={labelClass}>Special Eligibility Criteria</span>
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
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {tag}
                    </button>
                  );
                })}
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={profile.pwdStatus}
                    onChange={(e) => updateField('pwdStatus', e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-[#1D4ED8]"
                  />
                  Benchmark PwD
                </label>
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
                          ? 'border-[#1D4ED8] bg-blue-50 text-[#1D4ED8]'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:border-slate-300'
                      }`}
                    >
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => selectStep(1)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isSavingStep === 2}
                onClick={() => void handleSaveCurrentStep(2)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {isSavingStep === 2 ? 'Saving Step 2…' : 'Save Step 2'}
              </button>
              <button
                type="button"
                onClick={() => selectStep(3)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800"
              >
                Next: Core Documents
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Step 3: 5 Core Document Upload Cards */}
      {step === 3 && (
        <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h2 className="text-lg font-bold text-[#0F2744]">
                3. Core Reusable Document Vault
              </h2>
              <p className="text-xs text-slate-500">
                Upload a file or attach a sample document for testing. Reused across every application.
              </p>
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
              className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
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
                  className={`rounded-xl border p-4 transition ${
                    uploaded
                      ? 'border-emerald-200 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-bold text-[#0F2744]">
                        {slotInfo.title}{' '}
                        {isOptionalCategory && (
                          <span className="text-xs font-normal text-slate-500">(Optional)</span>
                        )}
                      </h3>
                      <p className="text-xs text-slate-600">{slotInfo.requiredNote}</p>
                    </div>
                    {uploaded && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Ready
                      </span>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <select
                      aria-label={`${slotInfo.title} type`}
                      value={docSubTypes[slotInfo.slot]}
                      onChange={(e) =>
                        setDocSubTypes((prev) => ({
                          ...prev,
                          [slotInfo.slot]: e.target.value,
                        }))
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-800"
                    >
                      {slotInfo.options.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>

                    <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8]">
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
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
                      className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] hover:bg-blue-100"
                    >
                      Use Sample
                    </button>
                  </div>

                  {uploaded && (
                    <p className="mt-2 truncate font-mono text-[11px] text-emerald-800">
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
              className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800"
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

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => selectStep(2)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={isSavingStep === 3}
                onClick={() => void handleSaveCurrentStep(3)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-600 bg-emerald-50 px-4 py-2 text-sm font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
              >
                <Save className="h-4 w-4" aria-hidden="true" />
                {isSavingStep === 3 ? 'Saving Step 3…' : 'Save Step 3'}
              </button>

              <button
                type="submit"
                disabled={isMatching}
                className="inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                {isMatching
                  ? 'Evaluating Eligible Scholarships…'
                  : session
                    ? 'Save Profile & Find Eligible Scholarships'
                    : 'Create Account & Find Eligible Scholarships'}
              </button>
            </div>
          </div>
        </section>
      )}
    </form>
  );
};
