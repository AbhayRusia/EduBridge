import type {
  BatchSelectionResult,
  CollectedGapData,
  DashboardApplicationStatus,
  GapRequirement,
  InterviewPrepPackage,
  PreparedApplication,
  RenewalRecord,
  Scholarship,
  StudentAccountSession,
  StudentApplicationRecord,
  StudentProfile,
} from '../types/edubridge';
import type {
  DbRecommendationResponse,
  DbScholarshipRecord,
  DbScholarshipStatus,
  StudentQueryCriteria,
} from '../types/scholarshipDb';
import { generateGroundedSopDraft } from '../core/gapEngine';
import {
  prepareAndValidateForPortal,
  submitApprovedPortalApplication,
} from '../core/executionAgent';
import { generateGroundedInterviewPrep } from '../core/interviewEngine';

async function postJson<T>(url: string, body: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Request failed (${res.status})`);
  }
  return (await res.json()) as T;
}

export async function fetchHealthStatus(): Promise<{
  geminiConfigured: boolean;
  catalogCount: number;
}> {
  try {
    const res = await fetch('/api/health');
    if (res.ok) {
      return (await res.json()) as { geminiConfigured: boolean; catalogCount: number };
    }
  } catch {
    // Offline fallback
  }
  return { geminiConfigured: false, catalogCount: 0 };
}

export async function fetchScholarshipsCatalog(): Promise<Scholarship[]> {
  const res = await fetch('/api/scholarships');
  if (!res.ok) {
    throw new Error(`Failed to load scholarship catalog (${res.status})`);
  }
  const data = (await res.json()) as { scholarships: Scholarship[] };
  return data.scholarships;
}

export async function runMatchingAgent(profile: StudentProfile): Promise<BatchSelectionResult> {
  return postJson<BatchSelectionResult>('/api/agent/match', { profile });
}

export async function draftSopAnswer(
  profile: StudentProfile,
  scholarship: Scholarship,
  requirement: GapRequirement
): Promise<{ answer: string; source: 'gemini' | 'deterministic' }> {
  try {
    return await postJson<{ answer: string; source: 'gemini' | 'deterministic' }>(
      '/api/ai/draft-sop',
      {
        profile,
        scholarshipId: scholarship.id,
        requirementId: requirement.id,
      }
    );
  } catch {
    return {
      answer: generateGroundedSopDraft(profile, scholarship, requirement),
      source: 'deterministic',
    };
  }
}

export async function prepareSandboxApplication(
  profile: StudentProfile,
  scholarship: Scholarship,
  gapData: CollectedGapData
): Promise<PreparedApplication> {
  try {
    const res = await postJson<{ prepared: PreparedApplication }>('/api/portal/prepare', {
      profile,
      scholarshipId: scholarship.id,
      gapData,
    });
    return res.prepared;
  } catch {
    return prepareAndValidateForPortal(profile, scholarship, gapData);
  }
}

export async function submitSandboxApplication(
  prepared: PreparedApplication
): Promise<PreparedApplication> {
  try {
    const res = await postJson<{ submitted: PreparedApplication }>('/api/portal/submit', {
      prepared,
    });
    return res.submitted;
  } catch {
    return submitApprovedPortalApplication(prepared);
  }
}

export async function fetchInterviewPrepPackage(
  profile: StudentProfile,
  scholarship: Scholarship,
  gapData: CollectedGapData,
  roundNumber: number
): Promise<InterviewPrepPackage> {
  try {
    const res = await postJson<{ prepPackage: InterviewPrepPackage }>(
      '/api/ai/interview-prep',
      {
        profile,
        scholarshipId: scholarship.id,
        gapData,
        roundNumber,
      }
    );
    return res.prepPackage;
  } catch {
    return generateGroundedInterviewPrep(profile, scholarship, gapData, roundNumber);
  }
}

export async function registerStudent(payload: {
  email: string;
  password: string;
  profile: StudentProfile;
  gapData: CollectedGapData;
}): Promise<StudentAccountSession & { applications: StudentApplicationRecord[] }> {
  return postJson<StudentAccountSession & { applications: StudentApplicationRecord[] }>(
    '/api/auth/register',
    payload
  );
}

export async function loginStudent(
  email: string,
  password: string
): Promise<StudentAccountSession & { applications: StudentApplicationRecord[] }> {
  return postJson<StudentAccountSession & { applications: StudentApplicationRecord[] }>(
    '/api/auth/login',
    { email, password }
  );
}

export async function demoLoginStudent(
  presetId?: string
): Promise<StudentAccountSession & { applications: StudentApplicationRecord[] }> {
  return postJson<StudentAccountSession & { applications: StudentApplicationRecord[] }>(
    '/api/auth/demo-login',
    { presetId }
  );
}

export async function logoutStudent(token: string): Promise<void> {
  await postJson('/api/auth/logout', {}, token).catch(() => {});
}

export async function fetchCurrentSession(token: string): Promise<{
  student: StudentAccountSession['student'];
  applications: StudentApplicationRecord[];
} | null> {
  const res = await fetch('/api/auth/me', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    return null;
  }
  return (await res.json()) as {
    student: StudentAccountSession['student'];
    applications: StudentApplicationRecord[];
  };
}

export async function saveStudentProfileRemote(
  token: string,
  profile: StudentProfile,
  gapData: CollectedGapData
): Promise<void> {
  const res = await fetch('/api/student/profile', {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ profile, gapData }),
  });
  if (!res.ok) {
    throw new Error(`Failed to save profile (${res.status})`);
  }
}

export async function persistStudentApplications(
  token: string,
  applications: Array<{
    scholarshipId: string;
    scholarshipName: string;
    provider: string;
    awardAmountINR: number;
    awardLabel: string;
    trackingId: string;
    status: DashboardApplicationStatus;
    pipelineStage: StudentApplicationRecord['pipelineStage'];
    activeRoundNumber: number;
    interviewWindowLabel: string;
    nextRenewalDate: string | null;
    mappedPayload: Record<string, string>;
    attachedDocs: Array<{ label: string; fileName: string; source: string }>;
    agentLogs: Array<{ timestamp: string; title: string; detail: string }>;
    renewal: RenewalRecord | null;
    submittedAt: string;
  }>
): Promise<StudentApplicationRecord[]> {
  const res = await postJson<{ applications: StudentApplicationRecord[] }>(
    '/api/student/applications',
    { applications },
    token
  );
  return res.applications;
}

export async function patchStudentApplication(
  token: string,
  applicationId: string,
  patch: {
    status?: DashboardApplicationStatus;
    pipelineStage?: StudentApplicationRecord['pipelineStage'];
    activeRoundNumber?: number;
    interviewWindowLabel?: string;
    nextRenewalDate?: string | null;
    renewal?: RenewalRecord | null;
    appendLog?: { timestamp: string; title: string; detail: string };
  }
): Promise<StudentApplicationRecord> {
  const res = await fetch(`/api/student/applications/${encodeURIComponent(applicationId)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(patch),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Failed to update application (${res.status})`);
  }
  const data = (await res.json()) as { application: StudentApplicationRecord };
  return data.application;
}

export async function fetchDbScholarships(params?: {
  status?: DbScholarshipStatus;
  search?: string;
  needsRefresh?: boolean;
}): Promise<DbScholarshipRecord[]> {
  const qs = new URLSearchParams();
  if (params?.status) qs.set('status', params.status);
  if (params?.search) qs.set('search', params.search);
  if (params?.needsRefresh) qs.set('needsRefresh', 'true');
  const url = `/api/db/scholarships${qs.toString() ? `?${qs.toString()}` : ''}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch SQL scholarship catalog (${res.status})`);
  }
  const data = (await res.json()) as { records: DbScholarshipRecord[] };
  return data.records;
}

export async function queryDbRecommendations(
  criteria: StudentQueryCriteria,
  includeUpcoming = false
): Promise<DbRecommendationResponse> {
  return postJson<DbRecommendationResponse>('/api/db/recommend', {
    criteria,
    includeUpcoming,
  });
}

export async function refreshDbScholarship(
  id: string,
  payload: {
    status: DbScholarshipStatus;
    applicationStartDate?: string | null;
    applicationDeadlineDate?: string | null;
    nextRefreshDueDate?: string | null;
    verificationNotes?: string | null;
  }
): Promise<DbScholarshipRecord> {
  const res = await fetch(`/api/db/scholarships/${encodeURIComponent(id)}/refresh`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const errBody = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(errBody.error || `Refresh failed (${res.status})`);
  }
  const data = (await res.json()) as { record: DbScholarshipRecord };
  return data.record;
}


