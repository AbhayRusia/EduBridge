export type WorkflowStage = 1 | 2 | 3 | 4 | 5 | 6;

export type EducationLevel =
  | 'High School'
  | 'Diploma/ITI'
  | 'Undergraduate'
  | 'Postgraduate';

export type SocialCategory = 'General' | 'OBC' | 'SC' | 'ST' | 'EWS';

export type ScholarshipCategory =
  | 'Merit-Based'
  | 'Need-Based'
  | 'State/Government'
  | 'Private/Corporate'
  | 'Specialized Grant';

export type SpecialTag =
  | 'First-Generation Student'
  | 'Single Girl Child'
  | 'Merit Ranker'
  | 'Sports Quota'
  | 'Rural Background'
  | 'Women in STEM';

export type OnboardingDocSlot =
  | 'identity'
  | 'academic'
  | 'category'
  | 'income'
  | 'domicile';

export interface OnboardingDocument {
  slot: OnboardingDocSlot;
  docType: string;
  fileName: string;
  fileSizeKB: number;
  mimeType: string;
  isMockSample: boolean;
  verified: boolean;
  uploadedAt: string;
}

export interface StudentProfile {
  // Personal & Contact
  fullName: string;
  dateOfBirth: string;
  gender: 'Female' | 'Male' | 'Non-Binary' | 'Prefer not to say';
  email: string;
  phone: string;
  currentCity: string;
  currentState: string;
  domicileState: string;

  // Academic Background
  educationLevel: EducationLevel;
  degreeProgram: string;
  branchStream: string;
  currentYearOrSem: string;
  expectedGraduationYear: string;
  institutionName: string;
  institutionType: 'Government' | 'Government-Aided' | 'Private University' | 'Autonomous';
  scoreType: 'CGPA' | 'Percentage';
  scoreValue: number;
  previousExamName: string;

  // Socio-Economic & Eligibility
  category: SocialCategory;
  annualFamilyIncomeLPA: number;
  incomeBracket: string;
  pwdStatus: boolean;
  specialTags: SpecialTag[];

  // Preferences
  preferredTypes: ScholarshipCategory[];
  maxAutoApplyCount: number;
  notifications: {
    inApp: boolean;
    emailDigest: boolean;
    interviewAlerts: boolean;
    renewalReminders: boolean;
  };

  // Core Documents
  documents: Partial<Record<OnboardingDocSlot, OnboardingDocument>>;
  onboardingCompletedSteps?: Array<1 | 2 | 3>;
}

export interface GapRequirement {
  id: string;
  kind: 'banking' | 'fees' | 'institution' | 'shortAnswer' | 'extraDoc';
  label: string;
  description: string;
  required: boolean;
  minWords?: number;
  maxWords?: number;
  docId?: string;
}

export interface InterviewRoundSpec {
  roundNumber: number;
  title: string;
  format: 'Technical + Background Panel' | 'HR & Need Verification' | 'Leadership & Vision Jury';
  durationMinutes: number;
  focusAreas: string[];
}

export interface SelectionProcessConfig {
  hasInterview: boolean;
  stages: DashboardApplicationStatus[];
  processSummary: string;
}

export interface RenewalPolicy {
  renewable: boolean;
  minRenewalCGPA: number;
  maxRenewalIncomeLPA: number;
  requiredDocs: string[];
  renewalWindowMonthsAfterAward: number;
  notes: string;
}

export interface Scholarship {
  id: string;
  name: string;
  provider: string;
  category: ScholarshipCategory;
  tracks?: ScholarshipCategory[];
  awardAmountINR: number;
  awardLabel: string;
  deadlineISO: string;
  daysLeft: number;
  exclusivityGroup: 'central-govt' | 'state-govt' | 'independent';
  estimatedEffortMinutes: number;
  baseSelectionRate: number; // 0-1
  summary: string;
  eligibility: {
    minScorePercent: number;
    minCgpa?: number;
    maxIncomeLPA: number;
    hasIncomeLimit?: boolean;
    allowedCategories: SocialCategory[];
    allowedEducationLevels: EducationLevel[];
    allowedStudyYears?: string[];
    allowedGenders?: Array<'Female' | 'Male' | 'Non-Binary' | 'Prefer not to say'>;
    requiredDomicileStates?: string[];
    preferredBranches?: string[];
    courseFieldLabel?: string;
    requiredSpecialTags?: SpecialTag[];
    pwdPriority?: boolean;
    qualitativeCriteria?: string[];
  };
  portalSchema: {
    portalUrl: string;
    requiresPercentage: boolean;
    strictIfscUppercase: boolean;
    requiresDeclaration: boolean;
  };
  gapRequirements: GapRequirement[];
  selectionProcess?: SelectionProcessConfig;
  interviewRounds: InterviewRoundSpec[];
  renewalPolicy: RenewalPolicy;
  dbStatus?: 'open' | 'upcoming' | 'closed' | 'unverified';
  officialSources?: Array<{
    organization: string;
    url: string;
    checkedDate: string;
    verificationStatus: string;
  }>;
  humanReviewNotes?: string[];
  verificationPrompt?: string;
}

export interface CriterionCheck {
  criterion: string;
  status: 'pass' | 'partial' | 'fail';
  detail: string;
}

export interface MatchResult {
  scholarship: Scholarship;
  eligible: boolean;
  fitScore: number; // 0-100
  probabilityScore: number; // 0-100
  expectedValueINR: number;
  explanation: string;
  criteriaBreakdown: CriterionCheck[];
  recommendedByAgent: boolean;
  recommendationReason: string;
  conflictWarning?: string;
  humanReviewNotes?: string[];
  verificationPrompt?: string;
}

export interface BatchSelectionResult {
  matches: MatchResult[];
  recommendedIds: string[];
  agentStrategySummary: string;
  totalPotentialAwardINR: number;
  estimatedManualMinutesSaved: number;
  excludedCounts?: {
    unverified: number;
    closed: number;
    upcoming: number;
  };
  disclaimer?: string;
}

export interface CollectedGapData {
  banking: {
    accountHolderName: string;
    accountNumber: string;
    ifscCode: string;
    bankName: string;
  };
  fees: {
    annualTuitionFeeINR: string;
    hostelFeeINR: string;
    existingAidINR: string;
  };
  institution: {
    aisheCode: string;
    nodalOfficerEmail: string;
    enrollmentNumber: string;
  };
  shortAnswers: Record<
    string,
    {
      scholarshipId: string;
      requirementId: string;
      prompt: string;
      answer: string;
      aiDrafted: boolean;
      aiSource?: 'gemini' | 'deterministic';
    }
  >;
  extraDocs: Record<
    string,
    {
      requirementId: string;
      fileName: string;
      fileSizeKB: number;
      isMockSample: boolean;
      uploadedAt: string;
    }
  >;
}

export interface ScholarshipGapAnalysis {
  scholarshipId: string;
  scholarshipName: string;
  reusedFromStage1: string[];
  missingItems: GapRequirement[];
  completionPercent: number;
  readyForExecution: boolean;
}

export interface PortalValidationIssue {
  code: string;
  field: string;
  message: string;
  severity: 'error' | 'warning';
}

export interface AutonomousRecovery {
  issueCode: string;
  field: string;
  beforeValue: string;
  afterValue: string;
  resolutionNote: string;
}

export interface PreparedApplication {
  scholarshipId: string;
  scholarshipName: string;
  provider: string;
  portalUrl: string;
  awardLabel: string;
  status:
    | 'queued'
    | 'validating'
    | 'recovered'
    | 'awaiting_approval'
    | 'submitted'
    | 'blocked';
  mappedPayload: Record<string, string>;
  attachedDocs: Array<{ label: string; fileName: string; source: string }>;
  validationIssuesFound: PortalValidationIssue[];
  autonomousRecoveries: AutonomousRecovery[];
  humanApproved: boolean;
  declarationAccepted: boolean;
  trackingId?: string;
  submittedAt?: string;
  portalReceiptHash?: string;
}

export type ApplicationProgressStage =
  | 'Submitted'
  | 'Document Verification'
  | 'Under Review'
  | 'Interview Scheduled'
  | 'Decision Pending'
  | 'Status not confirmed'
  | 'Screening Cleared'
  | 'Round 1 Interview'
  | 'Round 2 Panel'
  | 'Awarded';

export interface ApplicationTrackRecord {
  scholarshipId: string;
  scholarshipName: string;
  provider: string;
  awardAmountINR: number;
  trackingId: string;
  submittedAt: string;
  currentStage: ApplicationProgressStage;
  activeRoundNumber: number;
  interviewWindowLabel: string;
}

export interface VideoScene {
  sceneNumber: number;
  title: string;
  durationSec: number;
  visualHeadline: string;
  bulletPoints: string[];
  narrationScript: string;
  coachingTip: string;
}

export interface MCQQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  groundingTag: string;
}

export interface InterviewPrepPackage {
  scholarshipId: string;
  scholarshipName: string;
  roundNumber: number;
  roundTitle: string;
  generatedBy: 'gemini' | 'grounded-engine';
  videoGuide: {
    title: string;
    totalDurationSec: number;
    scenes: VideoScene[];
  };
  pdfNotes: {
    executiveSummary: string;
    keyTalkingPoints: string[];
    applicationAlignment: Array<{
      topic: string;
      submittedHighlight: string;
      panelAdvice: string;
    }>;
    likelyQuestions: Array<{
      question: string;
      suggestedApproach: string;
    }>;
  };
  mcqs: MCQQuestion[];
}

export interface RenewalRecord {
  scholarshipId: string;
  scholarshipName: string;
  awardAmountINR: number;
  timelineMonth: 0 | 9 | 11 | 12; // 0=Awarded, 9=Upcoming, 11=Window Open, 12=Urgent
  latestCGPA: number;
  promotedToYear: string;
  backlogsCount: number;
  updatedIncomeLPA: number;
  docsUploaded: {
    latestMarksheet: boolean;
    updatedIncomeCert: boolean;
    bonafideContinuation: boolean;
  };
  eligibilityStatus: 'eligible' | 'needs_review' | 'ineligible';
  agentGuidance: string[];
  renewalSubmitted: boolean;
  renewalTrackingId?: string;
}

export type AgentLogType =
  | 'plan'
  | 'tool_call'
  | 'constraint_check'
  | 'error_recovery'
  | 'adaptation'
  | 'approval_gate'
  | 'success';

export interface AgentLogEntry {
  id: string;
  timestamp: string;
  stage: WorkflowStage;
  type: AgentLogType;
  title: string;
  detail: string;
  toolName?: string;
}

export type AppRoutePath =
  | '/'
  | '/onboarding'
  | '/recommendations'
  | '/gaps'
  | '/dashboard'
  | '/catalog';

export type DashboardApplicationStatus =
  | 'Submitted'
  | 'Document Verification'
  | 'Under Review'
  | 'Decision Pending'
  | 'Status not confirmed'
  | 'Under Process'
  | 'Interview Scheduled'
  | 'Awarded'
  | 'Rejected';

export interface StudentApplicationRecord {
  id: string;
  scholarshipId: string;
  scholarshipName: string;
  provider: string;
  awardAmountINR: number;
  awardLabel: string;
  trackingId: string;
  status: DashboardApplicationStatus;
  pipelineStage: ApplicationProgressStage | 'Rejected';
  activeRoundNumber: number;
  interviewWindowLabel: string;
  nextRenewalDate: string | null;
  mappedPayload: Record<string, string>;
  attachedDocs: Array<{ label: string; fileName: string; source: string }>;
  agentLogs: Array<{ timestamp: string; title: string; detail: string }>;
  renewal: RenewalRecord | null;
  submittedAt: string;
  updatedAt: string;
}

export interface StudentAccountSession {
  token: string;
  student: {
    id: string;
    email: string;
    fullName: string;
    isDemo: boolean;
    profile: StudentProfile;
    gapData: CollectedGapData;
  };
}

