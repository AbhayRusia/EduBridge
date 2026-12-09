export type DbScholarshipStatus = 'open' | 'upcoming' | 'closed' | 'unverified';

export type DbProviderType =
  | 'central_government'
  | 'state_government'
  | 'statutory_body'
  | 'foundation_trust'
  | 'corporate_csr'
  | 'university_bank';

export type DbAwardFrequency =
  | 'one_time'
  | 'annual'
  | 'semester'
  | 'monthly'
  | 'tuition_waiver'
  | 'unspecified';

export type DbGeographicScope =
  | 'pan_india'
  | 'regional'
  | 'state_specific'
  | 'institution_specific';

export type DbExclusivityGroup = 'central_govt' | 'state_govt' | 'independent';

export type DbRuleType =
  | 'education_level'
  | 'course_field'
  | 'study_year'
  | 'min_marks_percent'
  | 'min_cgpa'
  | 'max_family_income_inr'
  | 'state_domicile'
  | 'category'
  | 'gender'
  | 'pwd_status'
  | 'age_max'
  | 'institution_type'
  | 'entrance_exam'
  | 'other_condition'
  | 'qualitative_review';

export type DbRuleOperator =
  | 'eq'
  | 'neq'
  | 'gte'
  | 'lte'
  | 'in'
  | 'not_in'
  | 'contains_any'
  | 'boolean_is'
  | 'manual_review';

export type DbSourceType =
  | 'national_portal'
  | 'state_portal'
  | 'govt_department'
  | 'provider_website'
  | 'official_guidelines'
  | 'official_application_page'
  | 'discovery_only';

export type DbVerificationStatus = 'verified' | 'partially_verified' | 'unverified' | 'stale';

export type DbDocumentCategory =
  | 'identity'
  | 'academic'
  | 'income'
  | 'category'
  | 'domicile'
  | 'disability'
  | 'banking'
  | 'institution'
  | 'entrance_admission'
  | 'other';

export interface DbScholarshipRow {
  id: string;
  name: string;
  provider: string;
  providerType: DbProviderType;
  shortSummary: string;
  awardAmountMinINR: number | null;
  awardAmountMaxINR: number | null;
  awardFrequency: DbAwardFrequency;
  awardDetailsNote: string | null;
  applicationStartDate: string | null;
  applicationDeadlineDate: string | null;
  applicationUrl: string;
  geographicScope: DbGeographicScope;
  scopeRegion: string;
  exclusivityGroup: DbExclusivityGroup;
  status: DbScholarshipStatus;
  verificationNotes: string | null;
  lastUpdatedAt: string;
  nextRefreshDueDate: string | null;
}

export interface DbEligibilityRuleRow {
  id: string;
  scholarshipId: string;
  ruleGroup: string;
  ruleType: DbRuleType;
  operator: DbRuleOperator;
  educationLevel?: string | null;
  courseField?: string | null;
  studyYear?: string | null;
  minMarksPercent?: number | null;
  minCgpa?: number | null;
  maxFamilyIncomeINR?: number | null;
  stateDomicile?: string | null;
  category?: string | null;
  gender?: string | null;
  otherConditionKey?: string | null;
  valueText?: string | null;
  valueNumeric?: number | null;
  valueJson?: string | null;
  isMandatory: boolean;
  requiresHumanReview: boolean;
  notes?: string | null;
}

export interface DbScholarshipSourceRow {
  id: string;
  scholarshipId: string;
  sourceOrganization: string;
  sourceUrl: string;
  sourceType: DbSourceType;
  isOfficialSource: boolean;
  checkedDate: string;
  verificationStatus: DbVerificationStatus;
  verificationNotes?: string | null;
}

export interface DbRequiredDocumentRow {
  id: string;
  scholarshipId: string;
  documentName: string;
  documentCategory: DbDocumentCategory;
  isMandatory: boolean;
  notes?: string | null;
}

export interface DbScholarshipRecord {
  scholarship: DbScholarshipRow;
  rules: DbEligibilityRuleRow[];
  sources: DbScholarshipSourceRow[];
  requiredDocuments: DbRequiredDocumentRow[];
}

export interface StudentQueryCriteria {
  educationLevel?: string;
  courseField?: string;
  studyYear?: string;
  marksPercent?: number;
  cgpa?: number;
  annualFamilyIncomeINR?: number;
  domicileState?: string;
  category?: string;
  gender?: string;
  pwdStatus?: boolean;
  age?: number;
  institutionType?: string;
}

export interface RuleEvaluationDetail {
  ruleId: string;
  ruleType: DbRuleType;
  operator: DbRuleOperator;
  expectedSummary: string;
  outcome: 'pass' | 'fail' | 'missing_student_input' | 'manual_review';
  detail: string;
  requiresHumanReview: boolean;
  notes?: string | null;
}

export interface DbRecommendationItem {
  // Source facts kept strictly separate from EduBridge derived assessment
  sourceRecord: DbScholarshipRecord;
  // Dynamically computed recommendation assessment
  derivedAssessment: {
    eligibleForConfidentRecommendation: boolean;
    matchStatus:
      | 'eligible'
      | 'eligible_with_manual_checks'
      | 'missing_student_input'
      | 'ineligible';
    derivedFitScore: number;
    criteriaEvaluated: RuleEvaluationDetail[];
    humanReviewNotes: string[];
    officialSources: Array<{
      organization: string;
      url: string;
      checkedDate: string;
      verificationStatus: DbVerificationStatus;
    }>;
    verificationPrompt: string;
  };
}

export interface DbRecommendationResponse {
  recommendations: DbRecommendationItem[];
  ineligibleOrIncomplete: DbRecommendationItem[];
  excludedCounts: {
    unverified: number;
    closed: number;
    upcoming: number;
  };
  disclaimer: string;
}
