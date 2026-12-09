// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  insertScholarshipRecord,
  listScholarships,
  openScholarshipDb,
} from '../server/db/scholarshipDb';
import { dbRecordToScholarship } from '../src/core/dbCatalogAdapter';
import {
  getInitialApplicationTrackingState,
  getNextStageOption,
  validateStatusTransition,
} from '../src/core/applicationProcess';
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
import { prepareAndValidateForPortal } from '../src/core/executionAgent';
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

function buildSqlBackedCatalog() {
  const db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: true });

  // Add two verified open scholarships in memory to verify multi-track private/state matching & deduplication
  insertScholarshipRecord(db, {
    scholarship: {
      id: 'test-reliance-ug-open',
      name: 'Reliance Foundation Undergraduate Scholarship (Test Verified Cycle)',
      provider: 'Reliance Foundation',
      providerType: 'foundation_trust',
      shortSummary: 'Verified merit-cum-means UG grant.',
      awardAmountMinINR: 200000,
      awardAmountMaxINR: 200000,
      awardFrequency: 'annual',
      awardDetailsNote: 'INR 2,00,000',
      applicationStartDate: '2026-10-01',
      applicationDeadlineDate: '2026-12-31',
      applicationUrl: 'https://scholarships.reliancefoundation.org/',
      geographicScope: 'pan_india',
      scopeRegion: 'India',
      exclusivityGroup: 'independent',
      status: 'open',
      verificationNotes: 'Test verified cycle',
      nextRefreshDueDate: '2027-01-15',
    },
    rules: [
      {
        id: 'r-test-rf-edu',
        ruleGroup: 'default',
        ruleType: 'education_level',
        operator: 'eq',
        valueText: 'Undergraduate',
        isMandatory: true,
        requiresHumanReview: false,
      },
      {
        id: 'r-test-rf-inc',
        ruleGroup: 'default',
        ruleType: 'max_family_income_inr',
        operator: 'lte',
        valueNumeric: 1500000,
        isMandatory: true,
        requiresHumanReview: false,
      },
    ],
    sources: [
      {
        id: 'src-test-rf',
        sourceOrganization: 'Reliance Foundation',
        sourceUrl: 'https://scholarships.reliancefoundation.org/',
        sourceType: 'provider_website',
        isOfficialSource: true,
        checkedDate: '2026-12-08',
        verificationStatus: 'verified',
      },
    ],
    requiredDocuments: [
      {
        id: 'fee-receipt',
        documentName: 'Bonafide & Fee Receipt',
        documentCategory: 'institution',
        isMandatory: true,
      },
    ],
  });

  insertScholarshipRecord(db, {
    scholarship: {
      id: 'test-raj-state-open',
      name: 'Rajasthan State Post-Matric Scholarship (Test Verified Cycle)',
      provider: 'Social Justice & Empowerment Dept, Govt. of Rajasthan',
      providerType: 'state_government',
      shortSummary: 'State domicile post-matric grant.',
      awardAmountMinINR: 40000,
      awardAmountMaxINR: 40000,
      awardFrequency: 'annual',
      awardDetailsNote: 'INR 40,000',
      applicationStartDate: '2026-10-01',
      applicationDeadlineDate: '2026-12-31',
      applicationUrl: 'https://sje.rajasthan.gov.in/',
      geographicScope: 'state_specific',
      scopeRegion: 'Rajasthan',
      exclusivityGroup: 'state_govt',
      status: 'open',
      verificationNotes: 'Test verified cycle',
      nextRefreshDueDate: '2027-01-15',
    },
    rules: [
      {
        id: 'r-test-raj-dom',
        ruleGroup: 'default',
        ruleType: 'state_domicile',
        operator: 'eq',
        valueText: 'Rajasthan',
        isMandatory: true,
        requiresHumanReview: false,
      },
      {
        id: 'r-test-raj-inc',
        ruleGroup: 'default',
        ruleType: 'max_family_income_inr',
        operator: 'lte',
        valueNumeric: 500000,
        isMandatory: true,
        requiresHumanReview: false,
      },
    ],
    sources: [
      {
        id: 'src-test-raj',
        sourceOrganization: 'SJE Rajasthan',
        sourceUrl: 'https://sje.rajasthan.gov.in/',
        sourceType: 'state_portal',
        isOfficialSource: true,
        checkedDate: '2026-12-08',
        verificationStatus: 'verified',
      },
    ],
    requiredDocuments: [
      {
        id: 'fee-receipt-raj',
        documentName: 'Rajasthan Fee Receipt',
        documentCategory: 'institution',
        isMandatory: true,
      },
    ],
  });

  const records = listScholarships(db);
  const catalog = records.map(dbRecordToScholarship);
  db.close();
  return catalog;
}

describe('EduBridge Core Autonomous Agent Engines (SQLite-Backed)', () => {
  const aarav = SAMPLE_PROFILES[0].profile;
  const ananya = SAMPLE_PROFILES[1].profile;
  const catalog = buildSqlBackedCatalog();

  it('sanitizes HTML/XSS payloads and normalizes IFSC & CGPA', () => {
    expect(sanitizeText('<script>alert(1)</script> Aarav')).toBe('alert(1) Aarav');
    expect(normalizeIfsc(' sbin 0004192 ')).toBe('SBIN0004192');
    expect(cgpaToPercentage(8.9)).toBe(84.55);
  });

  it('matches eligibility accurately across gender and domicile from SQLite catalog', () => {
    const pragati = catalog.find((s) => s.id === 'aicte-pragati-degree')!;
    const rajState = catalog.find((s) => s.id === 'test-raj-state-open')!;

    expect(evaluateScholarship(aarav, pragati).eligible).toBe(false);
    expect(evaluateScholarship(ananya, pragati).eligible).toBe(true);

    expect(evaluateScholarship(aarav, rajState).eligible).toBe(true);
    expect(evaluateScholarship(ananya, rajState).eligible).toBe(false);
  });

  it('autonomously selects an optimal, conflict-free scholarship batch from SQLite records', () => {
    const openCatalog = catalog.filter((s) => s.dbStatus === 'open');
    const batch = runAutonomousBatchSelection(aarav, openCatalog);
    expect(batch.recommendedIds.length).toBeGreaterThanOrEqual(2);
    expect(batch.recommendedIds.length).toBeLessThanOrEqual(aarav.maxAutoApplyCount);
    expect(batch.totalPotentialAwardINR).toBeGreaterThan(200000);

    // Ensure central-govt exclusivity is respected
    const selectedCentralCount = batch.matches.filter(
      (m) =>
        batch.recommendedIds.includes(m.scholarship.id) &&
        m.scholarship.exclusivityGroup === 'central-govt'
    ).length;
    expect(selectedCentralCount).toBeLessThanOrEqual(1);
  });

  it('deduplicates shared Stage 3 gap requirements across selected SQLite scholarships', () => {
    const selected = catalog.filter((s) =>
      ['nsp-pm-usp-csscus', 'test-reliance-ug-open', 'test-raj-state-open'].includes(s.id)
    );
    const gapData = createInitialGapData(aarav);
    const initial = analyzeScholarshipGaps(aarav, selected, gapData);

    expect(initial.needsBanking).toBe(true);
    expect(initial.needsFees).toBe(true);
    expect(initial.needsInstitution).toBe(true);
    expect(initial.allReady).toBe(false);

    // Fill shared fields once and verify completion across all selected scholarships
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
    for (const docReq of initial.uniqueExtraDocs) {
      const docKey = docReq.docId || docReq.id;
      gapData.extraDocs[docKey] = {
        requirementId: docReq.id,
        fileName: `${docKey}.pdf`,
        fileSizeKB: 120,
        isMockSample: true,
        uploadedAt: '2026-12-08T10:00:00Z',
      };
    }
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

  it('detects and fixes formatting mismatches when preparing application packs without generating fake submission IDs', () => {
    const nsp = catalog.find((s) => s.id === 'nsp-pm-usp-csscus')!;
    const gapData = createInitialGapData(aarav);
    gapData.banking = {
      accountHolderName: aarav.fullName,
      accountNumber: '3849 2019 4412',
      ifscCode: 'sbin0004192',
      bankName: 'State Bank of India',
    };
    gapData.institution = {
      aisheCode: 'C-14209',
      nodalOfficerEmail: 'nodal@college.edu.in',
      enrollmentNumber: '2025EDU1042',
    };

    const prepared = prepareAndValidateForPortal(aarav, nsp, gapData);
    expect(prepared.status).toBe('ready_to_apply');
    expect(prepared.readyForPortal).toBe(true);
    expect(prepared.autonomousRecoveries.some((r) => r.issueCode === 'SCORE_UNIT_MISMATCH')).toBe(
      true
    );
    expect(prepared.autonomousRecoveries.some((r) => r.issueCode === 'IFSC_FORMAT_INVALID')).toBe(
      true
    );
    expect(prepared.mappedPayload.bank_ifsc).toBe('SBIN0004192');
    expect('trackingId' in prepared).toBe(false);
    expect('portalReceiptHash' in prepared).toBe(false);
  });

  it('generates grounded interview MCQs and valid downloadable PDF notes', () => {
    const reliance = catalog.find((s) => s.id === 'test-reliance-ug-open')!;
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
    const reliance = catalog.find((s) => s.id === 'test-reliance-ug-open')!;
    const initial = createInitialRenewalRecord(aarav, reliance);
    expect(initial.eligibilityStatus).toBe('eligible');

    const droppedCgpa = evaluateRenewalRecord(
      { ...initial, latestCGPA: 5.8 },
      reliance
    );
    expect(droppedCgpa.eligibilityStatus).toBe('needs_review');
    expect(droppedCgpa.agentGuidance.some((g) => g.includes('below the 6.5'))).toBe(true);
  });

  it('enforces explicit selection process rules so PM-USP never enters Interview Scheduled while interview schemes progress properly', () => {
    const pmUsp = catalog.find((s) => s.id === 'nsp-pm-usp-csscus')!;
    const ffe = catalog.find((s) => s.id === 'ffe-professional-ug')!;
    const reliancePg = catalog.find((s) => s.id === 'reliance-foundation-pg')!;

    expect(pmUsp.selectionProcess?.hasInterview).toBe(false);
    expect(pmUsp.interviewRounds).toHaveLength(0);
    expect(ffe.selectionProcess?.hasInterview).toBe(true);
    expect(ffe.interviewRounds.length).toBeGreaterThanOrEqual(1);
    expect(reliancePg.selectionProcess?.hasInterview).toBe(true);

    // Initial preparation always starts at Ready to apply or Preparing application (never Submitted or Interview Scheduled)
    const pmInitial = getInitialApplicationTrackingState(pmUsp, true);
    const ffeInitial = getInitialApplicationTrackingState(ffe, false);
    expect(pmInitial.status).toBe('Ready to apply');
    expect(ffeInitial.status).toBe('Preparing application');

    // PM-USP progresses solely through non-interview stages
    const pmStage1 = getNextStageOption('Ready to apply', pmUsp.selectionProcess!);
    expect(pmStage1).toBe('Opened official application page');
    const pmStage2 = getNextStageOption(pmStage1!, pmUsp.selectionProcess!);
    expect(pmStage2).toBe('Document Verification (Self-Reported)');
    const pmStage3 = getNextStageOption(pmStage2!, pmUsp.selectionProcess!);
    expect(pmStage3).toBe('Under Review (Self-Reported)');
    const pmStage4 = getNextStageOption(pmStage3!, pmUsp.selectionProcess!);
    expect(pmStage4).toBe('Decision Pending (Self-Reported)');
    expect(getNextStageOption(pmStage4!, pmUsp.selectionProcess!)).toBeNull();

    expect(
      validateStatusTransition(
        'nsp-pm-usp-csscus',
        'Interview Scheduled (Self-Reported)',
        'Under Review (Self-Reported)'
      ).ok
    ).toBe(false);

    // Interview-enabled scholarship cannot jump directly from Ready to apply -> Interview Scheduled (Self-Reported)
    expect(
      validateStatusTransition(
        'ffe-professional-ug',
        'Interview Scheduled (Self-Reported)',
        'Ready to apply'
      ).ok
    ).toBe(false);
    // Once it reaches Under Review (Self-Reported), the next sequential stage is Interview Scheduled (Self-Reported)
    expect(
      getNextStageOption('Under Review (Self-Reported)', ffe.selectionProcess!)
    ).toBe('Interview Scheduled (Self-Reported)');
    expect(
      validateStatusTransition(
        'ffe-professional-ug',
        'Interview Scheduled (Self-Reported)',
        'Under Review (Self-Reported)'
      ).ok
    ).toBe(true);
  });
});
