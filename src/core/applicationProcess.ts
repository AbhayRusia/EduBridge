import type {
  DashboardApplicationStatus,
  InterviewRoundSpec,
  Scholarship,
  SelectionProcessConfig,
  StudentApplicationRecord,
} from '../types/edubridge';

export const NON_INTERVIEW_DEFAULT_STAGES: DashboardApplicationStatus[] = [
  'Preparing application',
  'Ready to apply',
  'Opened official application page',
  'Document Verification (Self-Reported)',
  'Under Review (Self-Reported)',
  'Decision Pending (Self-Reported)',
];

export const INTERVIEW_DEFAULT_STAGES: DashboardApplicationStatus[] = [
  'Preparing application',
  'Ready to apply',
  'Opened official application page',
  'Document Verification (Self-Reported)',
  'Under Review (Self-Reported)',
  'Interview Scheduled (Self-Reported)',
  'Decision Pending (Self-Reported)',
];

export const SCHOLARSHIP_PROCESS_MAP: Record<
  string,
  {
    hasInterview: boolean;
    stages: DashboardApplicationStatus[];
    processSummary: string;
    interviewRounds: InterviewRoundSpec[];
  }
> = {
  'nsp-pm-usp-csscus': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'NSP Institute Nodal Verification & State Merit List (No Interview)',
    interviewRounds: [],
  },
  'aicte-pragati-degree': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'AICTE Institute Verification & Merit Shortlist (No Interview)',
    interviewRounds: [],
  },
  'aicte-saksham-degree': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'AICTE Institute & PwD Verification (No Interview)',
    interviewRounds: [],
  },
  'dst-inspire-she': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'DST Academic Merit & Document Verification (No Interview)',
    interviewRounds: [],
  },
  'ugc-ishan-uday-ner': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'NSP Institute & UGC Domicile Verification (No Interview)',
    interviewRounds: [],
  },
  'nsp-top-class-sc': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'Institute & Ministry Verification (No Interview)',
    interviewRounds: [],
  },
  'nsp-post-matric-obc-ebc-dnt': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'NSP Institute & State Verification (No Interview)',
    interviewRounds: [],
  },
  'mahadbt-rajarshi-shahu-ebc': {
    hasInterview: false,
    stages: NON_INTERVIEW_DEFAULT_STAGES,
    processSummary: 'MahaDBT Institute & Scrutiny Verification (No Interview)',
    interviewRounds: [],
  },
  'reliance-foundation-ug': {
    hasInterview: false,
    stages: [
      'Preparing application',
      'Ready to apply',
      'Opened official application page',
      'Under Review (Self-Reported)',
      'Decision Pending (Self-Reported)',
    ],
    processSummary: 'Online Aptitude Test & Merit-cum-Means Review (No Interview)',
    interviewRounds: [],
  },
  'reliance-foundation-pg': {
    hasInterview: true,
    stages: INTERVIEW_DEFAULT_STAGES,
    processSummary: 'Aptitude Screening, Document Review & Online Panel Interview',
    interviewRounds: [
      {
        roundNumber: 1,
        title: 'Online Panel Interview',
        format: 'Technical + Background Panel',
        durationMinutes: 25,
        focusAreas: [
          'Postgraduate research/technical depth',
          'Leadership and societal impact',
          'Statement of purpose alignment',
        ],
      },
    ],
  },
  'ffe-professional-ug': {
    hasInterview: true,
    stages: INTERVIEW_DEFAULT_STAGES,
    processSummary: 'Facilitator Document Verification & Selection Interview',
    interviewRounds: [
      {
        roundNumber: 1,
        title: 'Facilitator Verification & Selection Interview',
        format: 'HR & Need Verification',
        durationMinutes: 20,
        focusAreas: [
          'Academic consistency and entrance rank',
          'Family financial background verification',
          'Career motivation and community commitment',
        ],
      },
    ],
  },
};

export function getScholarshipProcessConfig(
  scholarshipId: string,
  explicitRounds?: InterviewRoundSpec[]
): SelectionProcessConfig & { interviewRounds: InterviewRoundSpec[] } {
  const configured = SCHOLARSHIP_PROCESS_MAP[scholarshipId];
  if (configured) {
    return {
      hasInterview: configured.hasInterview,
      stages: [...configured.stages],
      processSummary: configured.processSummary,
      interviewRounds: configured.interviewRounds,
    };
  }

  // Never infer an interview by default; only enable if explicitly configured with rounds
  if (explicitRounds && explicitRounds.length > 0) {
    return {
      hasInterview: true,
      stages: [...INTERVIEW_DEFAULT_STAGES],
      processSummary: `Configured Selection Process (${explicitRounds.length} Interview Round(s))`,
      interviewRounds: explicitRounds,
    };
  }

  return {
    hasInterview: false,
    stages: [...NON_INTERVIEW_DEFAULT_STAGES],
    processSummary: 'Verification & Merit Screening (No Interview Configured)',
    interviewRounds: [],
  };
}

export function isInPreparationOrHandoffStatus(status: DashboardApplicationStatus): boolean {
  return (
    status === 'Preparing application' ||
    status === 'Ready to apply' ||
    status === 'Opened official application page'
  );
}

export function isInProgressStatus(status: DashboardApplicationStatus): boolean {
  return (
    status === 'Preparing application' ||
    status === 'Ready to apply' ||
    status === 'Opened official application page' ||
    status === 'Status not confirmed' ||
    status === 'Document Verification (Self-Reported)' ||
    status === 'Under Review (Self-Reported)' ||
    status === 'Decision Pending (Self-Reported)'
  );
}

export function statusToPipelineStage(
  status: DashboardApplicationStatus
): StudentApplicationRecord['pipelineStage'] {
  return status;
}

export function getInitialApplicationTrackingState(
  scholarship: Scholarship,
  readyForPortal = true
): {
  status: DashboardApplicationStatus;
  pipelineStage: StudentApplicationRecord['pipelineStage'];
  interviewWindowLabel: string;
} {
  const process = scholarship.selectionProcess ?? getScholarshipProcessConfig(scholarship.id);
  const status: DashboardApplicationStatus = readyForPortal
    ? 'Ready to apply'
    : 'Preparing application';
  return {
    status,
    pipelineStage: status,
    interviewWindowLabel: readyForPortal
      ? `Prepared in EduBridge — open ${scholarship.portalSchema.portalUrl} to review and submit officially`
      : process.hasInterview
        ? 'Complete missing preparation items before opening official portal (includes interview later)'
        : 'Complete missing preparation items before opening official portal',
  };
}

export function getNextStageOption(
  currentStatus: DashboardApplicationStatus,
  processConfig: SelectionProcessConfig
): DashboardApplicationStatus | null {
  if (
    currentStatus === 'Awarded (Self-Reported)' ||
    currentStatus === 'Not Selected (Self-Reported)'
  ) {
    return null;
  }

  const stages = processConfig.stages;
  if (currentStatus === 'Status not confirmed') {
    return stages.find((s) => s.includes('(Self-Reported)')) ?? null;
  }

  const idx = stages.indexOf(currentStatus);
  if (idx === -1 || idx >= stages.length - 1) {
    return null;
  }

  const candidate = stages[idx + 1];
  if (candidate === 'Interview Scheduled (Self-Reported)' && !processConfig.hasInterview) {
    return null;
  }
  return candidate;
}

export function validateStatusTransition(
  scholarshipId: string,
  nextStatus: DashboardApplicationStatus,
  currentStatus?: DashboardApplicationStatus,
  explicitRounds?: InterviewRoundSpec[]
): { ok: true; processConfig: SelectionProcessConfig } | { ok: false; error: string } {
  const processConfig = getScholarshipProcessConfig(scholarshipId, explicitRounds);

  if (nextStatus === 'Interview Scheduled (Self-Reported)') {
    if (!processConfig.hasInterview) {
      return {
        ok: false,
        error: `Interview Scheduled (Self-Reported) is not applicable for "${scholarshipId}" because its configured process does not include an interview stage.`,
      };
    }
    if (
      currentStatus &&
      currentStatus !== 'Under Review (Self-Reported)' &&
      currentStatus !== 'Interview Scheduled (Self-Reported)' &&
      currentStatus !== 'Status not confirmed'
    ) {
      return {
        ok: false,
        error: `Cannot mark Interview Scheduled (Self-Reported) from "${currentStatus}". Update to Under Review (Self-Reported) first.`,
      };
    }
  }

  return { ok: true, processConfig };
}

export function defaultLabelForStatus(
  status: DashboardApplicationStatus,
  processConfig: SelectionProcessConfig,
  customNote?: string
): string {
  if (customNote && customNote.trim()) {
    return customNote.trim();
  }
  switch (status) {
    case 'Preparing application':
      return 'Preparing application details, documents, and drafts in EduBridge (not yet submitted)';
    case 'Ready to apply':
      return 'Application pack ready — open official scholarship portal to review and submit';
    case 'Opened official application page':
      return 'Opened official application page — EduBridge does not verify if official submission completed';
    case 'Status not confirmed':
      return 'Status not confirmed — check official scholarship portal for live update';
    case 'Document Verification (Self-Reported)':
      return 'Student-reported stage: Document Verification (not verified with provider portal)';
    case 'Under Review (Self-Reported)':
      return processConfig.hasInterview
        ? 'Student-reported stage: Under Review prior to interview shortlisting'
        : 'Student-reported stage: Under Review by scheme authority (no interview)';
    case 'Interview Scheduled (Self-Reported)':
      return 'Student-reported Interview Stage — practice tools unlocked (dates not synced with provider)';
    case 'Decision Pending (Self-Reported)':
      return 'Student-reported stage: Decision Pending — awaiting official result on provider portal';
    case 'Awarded (Self-Reported)':
      return 'Student-confirmed Award (Self-Reported) — EduBridge has not verified this with the provider';
    case 'Not Selected (Self-Reported)':
      return 'Student-reported outcome: Not Selected';
  }
}

const LEGACY_STATUS_MAP: Record<string, DashboardApplicationStatus> = {
  Submitted: 'Status not confirmed',
  'Under Process': 'Status not confirmed',
  'Document Verification': 'Document Verification (Self-Reported)',
  'Under Review': 'Under Review (Self-Reported)',
  'Decision Pending': 'Decision Pending (Self-Reported)',
  'Interview Scheduled': 'Interview Scheduled (Self-Reported)',
  Awarded: 'Awarded (Self-Reported)',
  Rejected: 'Not Selected (Self-Reported)',
};

export function mapLegacyStatus(rawStatus: string, scholarshipId: string, explicitRounds?: InterviewRoundSpec[]): DashboardApplicationStatus {
  const processConfig = getScholarshipProcessConfig(scholarshipId, explicitRounds);
  const mapped = (LEGACY_STATUS_MAP[rawStatus] || rawStatus) as DashboardApplicationStatus;
  if (mapped === 'Interview Scheduled (Self-Reported)' && !processConfig.hasInterview) {
    return 'Status not confirmed';
  }
  const validStatuses: DashboardApplicationStatus[] = [
    'Preparing application',
    'Ready to apply',
    'Opened official application page',
    'Status not confirmed',
    'Document Verification (Self-Reported)',
    'Under Review (Self-Reported)',
    'Interview Scheduled (Self-Reported)',
    'Decision Pending (Self-Reported)',
    'Awarded (Self-Reported)',
    'Not Selected (Self-Reported)',
  ];
  return validStatuses.includes(mapped) ? mapped : 'Status not confirmed';
}

export function normalizeStoredApplicationRecord(
  app: StudentApplicationRecord,
  explicitRounds?: InterviewRoundSpec[]
): StudentApplicationRecord {
  const processConfig = getScholarshipProcessConfig(app.scholarshipId, explicitRounds);
  const normalizedStatus = mapLegacyStatus(app.status, app.scholarshipId, explicitRounds);
  if (normalizedStatus !== app.status) {
    return {
      ...app,
      status: normalizedStatus,
      pipelineStage: normalizedStatus,
      interviewWindowLabel:
        normalizedStatus === 'Status not confirmed' && !processConfig.hasInterview
          ? 'Status not confirmed — verify live status on official portal (no interview in scheme process)'
          : defaultLabelForStatus(normalizedStatus, processConfig),
    };
  }
  return app;
}
