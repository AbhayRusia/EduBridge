import { describe, expect, it } from 'vitest';
import { SCHOLARSHIP_CATALOG } from '../src/data/scholarships';
import { SAMPLE_PROFILES } from '../src/data/sampleProfiles';
import {
  evaluateScholarship,
  runAutonomousBatchSelection,
} from '../src/core/matchingEngine';
import {
  analyzeScholarshipGaps,
  createInitialGapData,
  generateGroundedSopDraft,
} from '../src/core/gapEngine';
import {
  prepareAndValidateForPortal,
  submitApprovedPortalApplication,
} from '../src/core/executionAgent';
import { generateGroundedInterviewPrep } from '../src/core/interviewEngine';
import {
  createInitialRenewalRecord,
  evaluateRenewalRecord,
} from '../src/core/renewalEngine';
import {
  buildInterviewNotesPdfBlob,
  buildInterviewNotesPdfString,
} from '../src/core/pdfGenerator';
import {
  cgpaToPercentage,
  normalizeIfsc,
  sanitizeText,
} from '../src/core/sanitizer';

describe('EduBridge Core Autonomous Agent Engines', () => {
  const aarav = SAMPLE_PROFILES[0].profile;
  const ananya = SAMPLE_PROFILES[1].profile;

  it('sanitizes HTML/XSS payloads and normalizes IFSC & CGPA', () => {
    expect(sanitizeText('<script>alert(1)</script> Aarav')).toBe('alert(1) Aarav');
    expect(normalizeIfsc(' sbin 0004192 ')).toBe('SBIN0004192');
    expect(cgpaToPercentage(8.9)).toBe(84.55);
  });

  it('matches eligibility accurately across gender, domicile, and special tags', () => {
    const pragati = SCHOLARSHIP_CATALOG.find((s) => s.id === 'pragati-women-stem')!;
    const rajState = SCHOLARSHIP_CATALOG.find((s) => s.id === 'rajasthan-post-matric')!;
    const firstGen = SCHOLARSHIP_CATALOG.find((s) => s.id === 'first-gen-bridge')!;

    expect(evaluateScholarship(aarav, pragati).eligible).toBe(false);
    expect(evaluateScholarship(ananya, pragati).eligible).toBe(true);

    expect(evaluateScholarship(aarav, rajState).eligible).toBe(true);
    expect(evaluateScholarship(ananya, rajState).eligible).toBe(false);

    expect(evaluateScholarship(aarav, firstGen).eligible).toBe(true);
    expect(evaluateScholarship(ananya, firstGen).eligible).toBe(false);
  });

  it('autonomously selects an optimal, conflict-free scholarship batch', () => {
    const batch = runAutonomousBatchSelection(aarav, SCHOLARSHIP_CATALOG);
    expect(batch.recommendedIds.length).toBeGreaterThanOrEqual(3);
    expect(batch.recommendedIds.length).toBeLessThanOrEqual(aarav.maxAutoApplyCount);
    expect(batch.totalPotentialAwardINR).toBeGreaterThan(200000);

    // Ensure central-govt exclusivity is respected
    const selectedCentralCount = batch.matches.filter(
      (m) =>
        batch.recommendedIds.includes(m.scholarship.id) &&
        m.scholarship.exclusivityGroup === 'central-govt'
    ).length;
    expect(selectedCentralCount).toBeLessThanOrEqual(1);

    // Ensure broad Private & Government eligibility coverage
    const eligibleMatches = batch.matches.filter((m) => m.eligible);
    const privateCount = eligibleMatches.filter(
      (m) => m.scholarship.category === 'Private/Corporate'
    ).length;
    const govCount = eligibleMatches.filter(
      (m) =>
        m.scholarship.category === 'State/Government' ||
        m.scholarship.exclusivityGroup === 'central-govt'
    ).length;
    expect(eligibleMatches.length).toBeGreaterThanOrEqual(12);
    expect(privateCount).toBeGreaterThanOrEqual(6);
    expect(govCount).toBeGreaterThanOrEqual(4);
  });

  it('deduplicates shared Stage 3 gap requirements across selected scholarships', () => {
    const selected = SCHOLARSHIP_CATALOG.filter((s) =>
      ['nsp-merit-means', 'reliance-ug-stem', 'tata-samriddhi-need'].includes(s.id)
    );
    const gapData = createInitialGapData(aarav);
    const initial = analyzeScholarshipGaps(aarav, selected, gapData);

    expect(initial.needsBanking).toBe(true);
    expect(initial.needsFees).toBe(true);
    expect(initial.allReady).toBe(false);

    // Fill banking once and verify it satisfies banking across ALL 3 scholarships
    gapData.banking = {
      accountHolderName: aarav.fullName,
      accountNumber: '384920194412',
      ifscCode: 'sbin0004192',
      bankName: 'State Bank of India',
    };
    gapData.fees = {
      annualTuitionFeeINR: '92000',
      hostelFeeINR: '36000',
      existingAidINR: '0',
    };
    gapData.institution = {
      aisheCode: 'C-14209',
      nodalOfficerEmail: 'nodal@college.edu.in',
      enrollmentNumber: '2025EDU1042',
    };
    gapData.extraDocs['fee-receipt'] = {
      requirementId: 'fee-receipt-doc',
      fileName: 'fee_receipt.pdf',
      fileSizeKB: 120,
      isMockSample: true,
      uploadedAt: '2026-12-08T10:00:00Z',
    };
    for (const { scholarship, requirement } of initial.allEssays) {
      gapData.shortAnswers[`${scholarship.id}::${requirement.id}`] = {
        scholarshipId: scholarship.id,
        requirementId: requirement.id,
        prompt: requirement.label,
        answer: generateGroundedSopDraft(aarav, scholarship, requirement),
        aiDrafted: true,
        aiSource: 'deterministic',
      };
    }

    const completed = analyzeScholarshipGaps(aarav, selected, gapData);
    expect(completed.allReady).toBe(true);
  });

  it('catches and recovers validation issues autonomously and enforces approval gate', () => {
    const reliance = SCHOLARSHIP_CATALOG.find((s) => s.id === 'reliance-ug-stem')!;
    const gapData = createInitialGapData(aarav);
    gapData.banking = {
      accountHolderName: aarav.fullName,
      accountNumber: '3849 2019 4412',
      ifscCode: 'sbin0004192',
      bankName: 'State Bank of India',
    };
    gapData.fees.annualTuitionFeeINR = '92000';

    const prepared = prepareAndValidateForPortal(aarav, reliance, gapData);
    expect(prepared.status).toBe('awaiting_approval');
    expect(prepared.autonomousRecoveries.some((r) => r.issueCode === 'SCORE_UNIT_MISMATCH')).toBe(
      true
    );
    expect(prepared.autonomousRecoveries.some((r) => r.issueCode === 'IFSC_FORMAT_INVALID')).toBe(
      true
    );
    expect(prepared.mappedPayload.bank_ifsc).toBe('SBIN0004192');

    // Must throw if humanApproved / declarationAccepted is false
    expect(() => submitApprovedPortalApplication(prepared)).toThrow(/Approval gate violation/);

    const submitted = submitApprovedPortalApplication({
      ...prepared,
      humanApproved: true,
      declarationAccepted: true,
    });
    expect(submitted.status).toBe('submitted');
    expect(submitted.trackingId).toMatch(/^EB-2026-/);
  });

  it('generates grounded interview MCQs and valid downloadable PDF notes', () => {
    const reliance = SCHOLARSHIP_CATALOG.find((s) => s.id === 'reliance-ug-stem')!;
    const gapData = createInitialGapData(aarav);
    const prep = generateGroundedInterviewPrep(aarav, reliance, gapData, 1);

    expect(prep.mcqs).toHaveLength(5);
    expect(prep.mcqs[0].options[prep.mcqs[0].correctIndex]).toContain(
      String(aarav.annualFamilyIncomeLPA)
    );
    expect(prep.videoGuide.scenes.length).toBeGreaterThanOrEqual(4);

    const pdfBlob = buildInterviewNotesPdfBlob(prep);
    expect(pdfBlob.type).toBe('application/pdf');
    expect(pdfBlob.size).toBeGreaterThan(500);
    const text = buildInterviewNotesPdfString(prep);
    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('EduBridge Interview Preparation Brief');
  });

  it('evaluates next-year renewal readiness and flags CGPA drops', () => {
    const reliance = SCHOLARSHIP_CATALOG.find((s) => s.id === 'reliance-ug-stem')!;
    const initial = createInitialRenewalRecord(aarav, reliance);
    expect(initial.eligibilityStatus).toBe('eligible');

    const droppedCgpa = evaluateRenewalRecord(
      { ...initial, latestCGPA: 6.8 },
      reliance
    );
    expect(droppedCgpa.eligibilityStatus).toBe('needs_review');
    expect(droppedCgpa.agentGuidance.some((g) => g.includes('below the 8'))).toBe(true);
  });
});
