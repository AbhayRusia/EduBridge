import type {
  BatchSelectionResult,
  CriterionCheck,
  EducationLevel,
  GapRequirement,
  MatchResult,
  Scholarship,
  ScholarshipCategory,
  SocialCategory,
  StudentProfile,
} from '../types/edubridge';
import type {
  DbRecommendationItem,
  DbRecommendationResponse,
  DbScholarshipRecord,
  StudentQueryCriteria,
} from '../types/scholarshipDb';
import { getNormalizedPercentage } from './sanitizer';
import { getScholarshipProcessConfig } from './applicationProcess';

const ALL_CATEGORIES: SocialCategory[] = ['General', 'OBC', 'SC', 'ST', 'EWS'];
const ALL_LEVELS: EducationLevel[] = [
  'High School',
  'Diploma/ITI',
  'Undergraduate',
  'Postgraduate',
];

function parseJsonArray(jsonStr?: string | null, fallbackText?: string | null): string[] {
  if (jsonStr) {
    try {
      const parsed = JSON.parse(jsonStr);
      if (Array.isArray(parsed)) return parsed.map(String);
    } catch {
      // Fallback below
    }
  }
  if (fallbackText) {
    return fallbackText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function mapProviderToCategory(providerType: DbScholarshipRecord['scholarship']['providerType']): ScholarshipCategory {
  switch (providerType) {
    case 'central_government':
    case 'state_government':
    case 'statutory_body':
      return 'State/Government';
    case 'foundation_trust':
    case 'corporate_csr':
      return 'Private/Corporate';
    case 'university_bank':
      return 'Merit-Based';
  }
}

function computeDaysLeft(deadlineISO: string | null): number {
  if (!deadlineISO) return 30;
  const target = new Date(`${deadlineISO}T23:59:59Z`).getTime();
  if (!Number.isFinite(target)) return 30;
  const diffDays = Math.ceil((target - Date.now()) / (1000 * 60 * 60 * 24));
  return Math.max(0, diffDays);
}

function formatAwardLabel(record: DbScholarshipRecord['scholarship']): string {
  const min = record.awardAmountMinINR;
  const max = record.awardAmountMaxINR;
  const freqSuffix =
    record.awardFrequency === 'annual'
      ? ' / year'
      : record.awardFrequency === 'monthly'
        ? ' / month'
        : record.awardFrequency === 'semester'
          ? ' / semester'
          : '';
  if (max && min && max !== min) {
    return `₹${min.toLocaleString('en-IN')}–₹${max.toLocaleString('en-IN')}${freqSuffix}`;
  }
  if (max) {
    return `₹${max.toLocaleString('en-IN')}${freqSuffix}`;
  }
  if (min) {
    return `₹${min.toLocaleString('en-IN')}${freqSuffix}`;
  }
  return 'Fee / Allowance (See Guidelines)';
}

export function studentProfileToQueryCriteria(profile: StudentProfile): StudentQueryCriteria {
  const yearMatch = profile.currentYearOrSem.match(/(\d+(?:st|nd|rd|th)\s+Year)/i);
  return {
    educationLevel: profile.educationLevel,
    courseField: profile.branchStream,
    studyYear: yearMatch ? yearMatch[1] : profile.currentYearOrSem || undefined,
    marksPercent: getNormalizedPercentage(profile),
    cgpa: profile.scoreType === 'CGPA' ? profile.scoreValue : undefined,
    annualFamilyIncomeINR: Math.round((profile.annualFamilyIncomeLPA || 0) * 100000),
    domicileState: profile.domicileState || undefined,
    category: profile.category,
    gender: profile.gender,
    pwdStatus: profile.pwdStatus,
    institutionType: profile.institutionType,
  };
}

const QUALITATIVE_LABELS: Record<string, string> = {
  board_80th_percentile_no_gap_year: 'Class 12 ≥80th percentile · No gap year',
  max_two_girls_per_family_aicte_inst: 'AICTE-approved institute · Max 2 girls/family',
  pwd_40_percent: 'PwD ≥40% benchmark disability',
  top_1_percent_board_or_top_10k_jee_neet: 'Top 1% Class 12 or JEE/NEET Top 10,000',
  ugc_2f_12b_institution_and_ner_class12: 'Class 12 from NER · UGC-recognized institute',
  notified_premier_institution_slot: 'Notified premier institute (IIT/NIT/IIM)',
  resident_indian_and_aptitude_test: 'Resident Indian · Online Aptitude Test',
  open_merit_entrance_rank_cutoff: 'JEE/NEET/CLAT/CET merit rank',
  cap_admission_required: 'CAP counseling admission',
};

function deriveScholarshipTracks(
  record: DbScholarshipRecord,
  flags: {
    hasIncomeLimit: boolean;
    hasMeritCutoff: boolean;
    hasGenderRestriction: boolean;
    hasPwdRequirement: boolean;
    hasDomicileRestriction: boolean;
    hasCourseFieldRestriction: boolean;
    hasCategoryRestriction: boolean;
  }
): ScholarshipCategory[] {
  const tracks = new Set<ScholarshipCategory>();
  const s = record.scholarship;
  const summaryLower = s.shortSummary.toLowerCase();

  if (
    s.providerType === 'central_government' ||
    s.providerType === 'state_government' ||
    s.providerType === 'statutory_body'
  ) {
    tracks.add('State/Government');
  }
  if (s.providerType === 'foundation_trust' || s.providerType === 'corporate_csr') {
    tracks.add('Private/Corporate');
  }

  const mentionsMerit =
    flags.hasMeritCutoff ||
    summaryLower.includes('merit') ||
    summaryLower.includes('meritorious') ||
    record.rules.some(
      (r) =>
        r.otherConditionKey?.includes('percentile') ||
        r.otherConditionKey?.includes('top_1_percent') ||
        r.otherConditionKey?.includes('merit')
    );
  if (mentionsMerit || s.providerType === 'university_bank') {
    tracks.add('Merit-Based');
  }

  if (
    flags.hasIncomeLimit ||
    summaryLower.includes('need-based') ||
    summaryLower.includes('economically')
  ) {
    tracks.add('Need-Based');
  }

  if (
    flags.hasGenderRestriction ||
    flags.hasPwdRequirement ||
    flags.hasDomicileRestriction ||
    flags.hasCourseFieldRestriction ||
    flags.hasCategoryRestriction
  ) {
    tracks.add('Specialized Grant');
  }

  return Array.from(tracks);
}

export function dbRecordToScholarship(record: DbScholarshipRecord): Scholarship {
  const s = record.scholarship;
  const rules = record.rules;

  let minScorePercent = 0;
  let minCgpa: number | undefined;
  let maxIncomeLPA = 100;
  let hasIncomeLimit = false;
  let allowedCategories: SocialCategory[] = ALL_CATEGORIES;
  let allowedEducationLevels: EducationLevel[] = ALL_LEVELS;
  let allowedStudyYears: string[] | undefined;
  let allowedGenders: Scholarship['eligibility']['allowedGenders'];
  let requiredDomicileStates: string[] | undefined;
  let preferredBranches: string[] | undefined;
  let courseFieldLabel: string | undefined;
  let pwdPriority = false;
  const humanReviewNotes: string[] = [];
  const qualitativeCriteria: string[] = [];

  for (const r of rules) {
    if (r.requiresHumanReview || r.operator === 'manual_review') {
      humanReviewNotes.push(r.notes || r.valueText || 'Manual eligibility review required');
    }

    if (r.otherConditionKey && QUALITATIVE_LABELS[r.otherConditionKey]) {
      const label = QUALITATIVE_LABELS[r.otherConditionKey];
      if (!qualitativeCriteria.includes(label)) {
        qualitativeCriteria.push(label);
      }
    }

    if (r.ruleType === 'min_marks_percent') {
      minScorePercent = r.minMarksPercent ?? r.valueNumeric ?? 0;
    } else if (r.ruleType === 'min_cgpa') {
      const cgpa = r.minCgpa ?? r.valueNumeric ?? 0;
      minCgpa = cgpa > 0 ? cgpa : undefined;
      minScorePercent = Math.max(minScorePercent, Math.round(cgpa * 9.5 * 10) / 10);
    } else if (r.ruleType === 'max_family_income_inr') {
      const inr = r.maxFamilyIncomeINR ?? r.valueNumeric ?? 10000000;
      maxIncomeLPA = Math.round((inr / 100000) * 100) / 100;
      hasIncomeLimit = true;
    } else if (r.ruleType === 'category') {
      const vals = parseJsonArray(r.valueJson, r.valueText || r.category);
      const valid = vals.filter((v): v is SocialCategory =>
        ALL_CATEGORIES.includes(v as SocialCategory)
      );
      if (valid.length > 0) allowedCategories = valid;
    } else if (r.ruleType === 'education_level') {
      const vals = parseJsonArray(r.valueJson, r.valueText || r.educationLevel);
      const valid = vals.filter((v): v is EducationLevel =>
        ALL_LEVELS.includes(v as EducationLevel)
      );
      if (valid.length > 0) allowedEducationLevels = valid;
    } else if (r.ruleType === 'study_year') {
      if (r.valueText) {
        allowedStudyYears = r.valueText
          .split(',')
          .map((item) => item.trim())
          .filter(Boolean);
      } else {
        const vals = parseJsonArray(r.valueJson, r.studyYear);
        if (vals.length > 0) allowedStudyYears = vals;
      }
    } else if (r.ruleType === 'gender') {
      const vals = parseJsonArray(r.valueJson, r.valueText || r.gender);
      if (vals.length > 0) {
        allowedGenders = vals as Scholarship['eligibility']['allowedGenders'];
      }
    } else if (r.ruleType === 'state_domicile') {
      const vals = parseJsonArray(r.valueJson, r.valueText || r.stateDomicile);
      if (vals.length > 0) requiredDomicileStates = vals;
    } else if (r.ruleType === 'course_field') {
      const vals = parseJsonArray(r.valueJson, r.valueText || r.courseField);
      if (vals.length > 0) preferredBranches = vals;
      if (r.courseField) courseFieldLabel = r.courseField;
    } else if (r.ruleType === 'pwd_status') {
      pwdPriority = true;
    }
  }

  // Derive Stage 3 gap requirements cleanly from official requiredDocuments & providerType
  const gapRequirements: GapRequirement[] = [
    {
      id: 'banking-dbt',
      kind: 'banking',
      label: 'DBT-Linked Bank Account Details',
      description: 'Aadhaar-seeded student bank account for Direct Benefit Transfer.',
      required: true,
    },
  ];

  const isGovtOrStatutory =
    s.providerType === 'central_government' ||
    s.providerType === 'state_government' ||
    s.providerType === 'statutory_body';

  if (isGovtOrStatutory) {
    gapRequirements.push({
      id: 'institution-verify',
      kind: 'institution',
      label: 'Institution AISHE Code & Nodal Officer',
      description: 'Required for digital college/nodal verification on official portals.',
      required: true,
    });
  } else {
    gapRequirements.push({
      id: 'fee-summary',
      kind: 'fees',
      label: 'Annual Tuition & Fee Details',
      description: 'Used to verify unmet educational fee need.',
      required: true,
    });
    gapRequirements.push({
      id: `sop-${s.id}`,
      kind: 'shortAnswer',
      label: `Academic Motivation & Financial Need Statement (${s.provider})`,
      description: 'Grounded statement summarizing your academic standing and need.',
      required: true,
      minWords: 45,
      maxWords: 180,
    });
  }

  const stage1Covered = new Set(['identity', 'academic', 'income', 'category', 'domicile', 'banking']);
  for (const doc of record.requiredDocuments) {
    if (!stage1Covered.has(doc.documentCategory)) {
      const docKey = doc.documentCategory === 'institution' ? 'bonafide-fee' : doc.id;
      if (!gapRequirements.some((g) => g.docId === docKey)) {
        gapRequirements.push({
          id: doc.id,
          kind: 'extraDoc',
          label: doc.documentName,
          description: doc.notes || 'Official supporting document listed in guidelines.',
          required: doc.isMandatory,
          docId: docKey,
        });
      }
    }
  }

  const awardAmountINR = s.awardAmountMaxINR ?? s.awardAmountMinINR ?? 50000;
  const exclusivityGroup: Scholarship['exclusivityGroup'] =
    s.exclusivityGroup === 'central_govt'
      ? 'central-govt'
      : s.exclusivityGroup === 'state_govt'
        ? 'state-govt'
        : 'independent';

  const tracks = deriveScholarshipTracks(record, {
    hasIncomeLimit,
    hasMeritCutoff: minScorePercent > 0 || Boolean(minCgpa),
    hasGenderRestriction: Boolean(allowedGenders && allowedGenders.length > 0),
    hasPwdRequirement: pwdPriority,
    hasDomicileRestriction: Boolean(requiredDomicileStates && requiredDomicileStates.length > 0),
    hasCourseFieldRestriction: Boolean(preferredBranches && preferredBranches.length > 0),
    hasCategoryRestriction: allowedCategories.length < ALL_CATEGORIES.length,
  });

  const selectionProcess = getScholarshipProcessConfig(s.id);

  return {
    id: s.id,
    name: s.name,
    provider: s.provider,
    category: mapProviderToCategory(s.providerType),
    tracks,
    awardAmountINR,
    awardLabel: formatAwardLabel(s),
    deadlineISO: s.applicationDeadlineDate || 'Unverified',
    daysLeft: computeDaysLeft(s.applicationDeadlineDate),
    exclusivityGroup,
    estimatedEffortMinutes: 35,
    baseSelectionRate: 0.7,
    summary: s.shortSummary,
    eligibility: {
      minScorePercent,
      minCgpa,
      maxIncomeLPA,
      hasIncomeLimit,
      allowedCategories,
      allowedEducationLevels,
      allowedStudyYears,
      allowedGenders,
      requiredDomicileStates,
      preferredBranches,
      courseFieldLabel,
      pwdPriority: pwdPriority || undefined,
      qualitativeCriteria: qualitativeCriteria.length > 0 ? qualitativeCriteria : undefined,
    },
    portalSchema: {
      portalUrl: s.applicationUrl,
      requiresPercentage: true,
      strictIfscUppercase: true,
      requiresDeclaration: true,
    },
    gapRequirements,
    selectionProcess: {
      hasInterview: selectionProcess.hasInterview,
      stages: selectionProcess.stages,
      processSummary: selectionProcess.processSummary,
    },
    interviewRounds: selectionProcess.interviewRounds,
    renewalPolicy: {
      renewable: s.awardFrequency === 'annual',
      minRenewalCGPA: 6.5,
      maxRenewalIncomeLPA: maxIncomeLPA,
      requiredDocs: [
        'Latest Semester Marksheet',
        'Updated Family Income Certificate',
        'Institution Bonafide Continuation',
      ],
      renewalWindowMonthsAfterAward: 11,
      notes: 'Verify annual promotion, attendance, and renewal rules on the official portal.',
    },
    dbStatus: s.status,
    officialSources: record.sources
      .filter((src) => src.isOfficialSource)
      .map((src) => ({
        organization: src.sourceOrganization,
        url: src.sourceUrl,
        checkedDate: src.checkedDate,
        verificationStatus: src.verificationStatus,
      })),
    humanReviewNotes,
    verificationPrompt:
      'Verify current eligibility, award amount, and cycle deadline on the official source page before applying.',
  };
}

function dbItemToMatchResult(item: DbRecommendationItem): MatchResult {
  const scholarship = dbRecordToScholarship(item.sourceRecord);
  const da = item.derivedAssessment;
  const eligible = da.eligibleForConfidentRecommendation;

  const criteriaBreakdown: CriterionCheck[] = da.criteriaEvaluated.map((c) => ({
    criterion: c.ruleType.replace(/_/g, ' '),
    status:
      c.outcome === 'pass'
        ? 'pass'
        : c.outcome === 'manual_review' || c.outcome === 'missing_student_input'
          ? 'partial'
          : 'fail',
    detail: c.detail,
  }));

  const probabilityScore = eligible ? Math.min(90, Math.max(45, Math.round(da.derivedFitScore * 0.85))) : 0;
  const expectedValueINR = eligible
    ? Math.round(scholarship.awardAmountINR * (probabilityScore / 100))
    : 0;

  const failedDetails = da.criteriaEvaluated
    .filter((c) => c.outcome === 'fail' || c.outcome === 'missing_student_input')
    .map((c) => c.detail);

  const explanation = eligible
    ? `Verified ${da.derivedFitScore}% structured criteria fit from SQLite official catalog (${
        da.humanReviewNotes.length > 0
          ? `${da.humanReviewNotes.length} manual guideline check(s) noted`
          : 'all machine checks passed'
      }). ${da.verificationPrompt}`
    : `Excluded by criteria: ${failedDetails.join('; ') || 'Did not satisfy verified constraints.'}`;

  return {
    scholarship,
    eligible,
    fitScore: da.derivedFitScore,
    probabilityScore,
    expectedValueINR,
    explanation,
    criteriaBreakdown,
    recommendedByAgent: false,
    recommendationReason: '',
    humanReviewNotes: da.humanReviewNotes,
    verificationPrompt: da.verificationPrompt,
  };
}

export function dbRecommendationsToBatchResult(
  profile: StudentProfile,
  dbResponse: DbRecommendationResponse
): BatchSelectionResult {
  const maxBatch = Math.max(1, Math.min(25, profile.maxAutoApplyCount || 6));

  const eligibleMatches = dbResponse.recommendations.map(dbItemToMatchResult);
  const ineligibleMatches = dbResponse.ineligibleOrIncomplete.map(dbItemToMatchResult);

  const sortedEligible = [...eligibleMatches].sort((a, b) => {
    const scoreA = a.expectedValueINR / 1000 + a.fitScore * 1.4;
    const scoreB = b.expectedValueINR / 1000 + b.fitScore * 1.4;
    return scoreB - scoreA;
  });

  const recommendedIds: string[] = [];
  const usedGroups = new Set<string>();

  for (const item of sortedEligible) {
    if (recommendedIds.length >= maxBatch) break;
    const group = item.scholarship.exclusivityGroup;
    if (group !== 'independent' && usedGroups.has(group)) {
      item.conflictWarning = `Shares "${group}" exclusivity rules with an already selected higher-value scholarship.`;
      continue;
    }
    item.recommendedByAgent = true;
    item.recommendationReason = `Verified Open Match: ${item.fitScore}% criteria fit, deadline ${item.scholarship.deadlineISO}. Verify final rules on official portal.`;
    recommendedIds.push(item.scholarship.id);
    if (group !== 'independent') usedGroups.add(group);
  }

  const allMatches = [...sortedEligible, ...ineligibleMatches];
  const recommendedItems = sortedEligible.filter((m) => recommendedIds.includes(m.scholarship.id));
  const totalPotentialAwardINR = recommendedItems.reduce(
    (sum, item) => sum + item.scholarship.awardAmountINR,
    0
  );
  const estimatedManualMinutesSaved = recommendedItems.reduce(
    (sum, item) => sum + item.scholarship.estimatedEffortMinutes,
    0
  );

  const totalVerifiedPool = allMatches.length;
  const { unverified, closed } = dbResponse.excludedCounts;
  const agentStrategySummary =
    recommendedItems.length > 0
      ? `Queried SQLite official catalog: evaluated ${totalVerifiedPool} verified open scholarships (${unverified} unverified & ${closed} closed excluded), matched ${sortedEligible.length} eligible programs, enforced exclusivity rules, and selected ${recommendedItems.length} scholarship(s).`
      : `Queried SQLite official catalog (${totalVerifiedPool} verified open, ${unverified} unverified & ${closed} closed excluded); 0 matched all criteria for this profile.`;

  return {
    matches: allMatches,
    recommendedIds,
    agentStrategySummary,
    totalPotentialAwardINR,
    estimatedManualMinutesSaved,
    excludedCounts: dbResponse.excludedCounts,
    disclaimer: dbResponse.disclaimer,
  };
}
