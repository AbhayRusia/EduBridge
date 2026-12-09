import type {
  DashboardApplicationStatus,
  InterviewRoundSpec,
  Scholarship,
  SelectionProcessConfig,
  StudentApplicationRecord,
} from '../types/edubridge';

export const NON_INTERVIEW_DEFAULT_STAGES: DashboardApplicationStatus[] = [
  'Submitted',
  'Document Verification',
  'Under Review',
  'Decision Pending',
];

export const INTERVIEW_DEFAULT_STAGES: DashboardApplicationStatus[] = [
  'Submitted',
  'Document Verification',
  'Under Review',
  'Interview Scheduled',
  'Decision Pending',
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
    stages: ['Submitted', 'Under Review', 'Decision Pending'],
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

export function isInProgressStatus(status: DashboardApplicationStatus): boolean {
  return (
    status === 'Submitted' ||
    status === 'Document Verification' ||
    status === 'Under Review' ||
    status === 'Decision Pending' ||
    status === 'Under Process' ||
    status === 'Status not confirmed'
  );
}

export function statusToPipelineStage(
  status: DashboardApplicationStatus
): StudentApplicationRecord['pipelineStage'] {
  switch (status) {
    case 'Submitted':
      return 'Submitted';
    case 'Document Verification':
      return 'Document Verification';
    case 'Under Review':
      return 'Under Review';
    case 'Interview Scheduled':
      return 'Interview Scheduled';
    case 'Decision Pending':
      return 'Decision Pending';
    case 'Status not confirmed':
      return 'Status not confirmed';
    case 'Under Process':
      return 'Screening Cleared';
    case 'Awarded':
      return 'Awarded';
    case 'Rejected':
      return 'Rejected';
  }
}

export function getInitialApplicationTrackingState(scholarship: Scholarship): {
  status: DashboardApplicationStatus;
  pipelineStage: StudentApplicationRecord['pipelineStage'];
  interviewWindowLabel: string;
} {
  const process = scholarship.selectionProcess ?? getScholarshipProcessConfig(scholarship.id);
  return {
    status: 'Submitted',
    pipelineStage: 'Submitted',
    interviewWindowLabel: process.hasInterview
      ? 'Submitted via EduBridge — official portal screening pending (no interview scheduled yet)'
      : 'Submitted via EduBridge — official portal status not confirmed',
  };
}

export function getNextStageOption(
  currentStatus: DashboardApplicationStatus,
  processConfig: SelectionProcessConfig
): DashboardApplicationStatus | null {
  if (currentStatus === 'Awarded' || currentStatus === 'Rejected') {
    return null;
  }

  const stages = processConfig.stages;
  if (currentStatus === 'Status not confirmed' || currentStatus === 'Under Process') {
    return stages.find((s) => s !== 'Submitted') ?? null;
  }

  const idx = stages.indexOf(currentStatus);
  if (idx === -1 || idx >= stages.length - 1) {
    return null;
  }

  const candidate = stages[idx + 1];
  if (candidate === 'Interview Scheduled' && !processConfig.hasInterview) {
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

  if (nextStatus === 'Interview Scheduled') {
    if (!processConfig.hasInterview) {
      return {
        ok: false,
        error: `Interview Scheduled is not applicable for "${scholarshipId}" because its configured process does not include an interview stage.`,
      };
    }
    if (
      currentStatus &&
      currentStatus !== 'Under Review' &&
      currentStatus !== 'Interview Scheduled' &&
      currentStatus !== 'Status not confirmed' &&
      currentStatus !== 'Under Process'
    ) {
      return {
        ok: false,
        error: `Cannot mark Interview Scheduled from "${currentStatus}". Advance the application to Under Review first.`,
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
    case 'Submitted':
      return 'Submitted — awaiting confirmation from official portal';
    case 'Document Verification':
      return 'Student-recorded stage: Document Verification (no interview in this stage)';
    case 'Under Review':
      return processConfig.hasInterview
        ? 'Student-recorded stage: Under Review prior to interview shortlisting'
        : 'Student-recorded stage: Under Review by scheme authority (no interview)';
    case 'Decision Pending':
      return 'Student-recorded stage: Decision Pending — final merit/allotment awaited';
    case 'Status not confirmed':
      return 'Status not confirmed — check official scholarship portal for live update';
    case 'Under Process':
      return 'Under Process — status not verified with official portal';
    case 'Interview Scheduled':
      return 'Student-confirmed Interview Stage (add official date/time when received)';
    case 'Awarded':
      return 'Student-confirmed Award — not independently verified with provider';
    case 'Rejected':
      return 'Student-recorded Outcome: Not Selected / Rejected';
  }
}

export function normalizeStoredApplicationRecord(
  app: StudentApplicationRecord,
  explicitRounds?: InterviewRoundSpec[]
): StudentApplicationRecord {
  const processConfig = getScholarshipProcessConfig(app.scholarshipId, explicitRounds);
  if (app.status === 'Interview Scheduled' && !processConfig.hasInterview) {
    return {
      ...app,
      status: 'Status not confirmed',
      pipelineStage: 'Status not confirmed',
      interviewWindowLabel:
        'Status not confirmed — verify live status on official portal (no interview in scheme process)',
    };
  }
  return app;
}
