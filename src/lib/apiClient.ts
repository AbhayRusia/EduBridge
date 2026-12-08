import type {
  BatchSelectionResult,
  CollectedGapData,
  GapRequirement,
  InterviewPrepPackage,
  PreparedApplication,
  Scholarship,
  StudentProfile,
} from '../types/edubridge';
import { SCHOLARSHIP_CATALOG } from '../data/scholarships';
import { runAutonomousBatchSelection } from '../core/matchingEngine';
import { generateGroundedSopDraft } from '../core/gapEngine';
import {
  prepareAndValidateForPortal,
  submitApprovedPortalApplication,
} from '../core/executionAgent';
import { generateGroundedInterviewPrep } from '../core/interviewEngine';

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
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
    // Offline/static fallback
  }
  return { geminiConfigured: false, catalogCount: SCHOLARSHIP_CATALOG.length };
}

export async function runMatchingAgent(profile: StudentProfile): Promise<BatchSelectionResult> {
  try {
    return await postJson<BatchSelectionResult>('/api/agent/match', { profile });
  } catch {
    return runAutonomousBatchSelection(profile, SCHOLARSHIP_CATALOG);
  }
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
