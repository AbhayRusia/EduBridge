import type {
  AutonomousRecovery,
  CollectedGapData,
  PortalValidationIssue,
  PreparedApplication,
  Scholarship,
  StudentProfile,
} from '../types/edubridge';
import {
  cgpaToPercentage,
  getNormalizedPercentage,
  isValidIfsc,
  normalizeIfsc,
  sanitizeText,
} from './sanitizer';

/**
 * Prepares an application for the Sandboxed Scholarship Application Portal:
 * 1. Maps Stage 1 + Stage 3 data into the portal schema.
 * 2. Detects schema / validation mismatches (e.g., CGPA vs %, lowercase IFSC, whitespace).
 * 3. Autonomously recovers fixable validation issues and logs exact before->after audit trail.
 * 4. Pauses at `awaiting_approval` so human approval is strictly enforced before submission.
 */
export function prepareAndValidateForPortal(
  profile: StudentProfile,
  scholarship: Scholarship,
  gapData: CollectedGapData
): PreparedApplication {
  const issues: PortalValidationIssue[] = [];
  const recoveries: AutonomousRecovery[] = [];

  // Initial raw mapping (intentionally preserves raw user inputs so portal validator catches realistic mismatches)
  const rawScoreValue = String(profile.scoreValue);
  const rawIfsc = gapData.banking.ifscCode || '';

  const mappedPayload: Record<string, string> = {
    applicant_name: sanitizeText(profile.fullName, 120),
    date_of_birth: profile.dateOfBirth,
    gender: profile.gender,
    email: sanitizeText(profile.email, 160),
    phone: sanitizeText(profile.phone, 24),
    domicile_state: sanitizeText(profile.domicileState, 80),
    education_level: profile.educationLevel,
    degree_program: `${sanitizeText(profile.degreeProgram, 60)} - ${sanitizeText(profile.branchStream, 100)}`,
    institution_name: sanitizeText(profile.institutionName, 160),
    social_category: profile.category,
    annual_income_lpa: String(profile.annualFamilyIncomeLPA),
    academic_score: rawScoreValue,
    bank_account_holder: sanitizeText(gapData.banking.accountHolderName, 120),
    bank_account_number: sanitizeText(gapData.banking.accountNumber, 24),
    bank_ifsc: rawIfsc,
    bank_name: sanitizeText(gapData.banking.bankName, 80),
  };

  if (gapData.fees.annualTuitionFeeINR) {
    mappedPayload.annual_tuition_inr = sanitizeText(gapData.fees.annualTuitionFeeINR, 16);
    mappedPayload.hostel_fee_inr = sanitizeText(gapData.fees.hostelFeeINR || '0', 16);
  }
  if (gapData.institution.aisheCode) {
    mappedPayload.aishe_code = sanitizeText(gapData.institution.aisheCode, 24);
    mappedPayload.nodal_officer_email = sanitizeText(gapData.institution.nodalOfficerEmail, 120);
  }

  for (const req of scholarship.gapRequirements) {
    if (req.kind === 'shortAnswer') {
      const essay = gapData.shortAnswers[`${scholarship.id}::${req.id}`];
      mappedPayload[`essay_${req.id}`] = sanitizeText(essay?.answer || '', 3000);
    }
  }

  // --- Sandboxed Portal Schema Check & Autonomous Recovery ---

  // 1. Score format mismatch (CGPA vs Percentage)
  if (scholarship.portalSchema.requiresPercentage && profile.scoreType === 'CGPA') {
    const convertedPct = cgpaToPercentage(profile.scoreValue);
    issues.push({
      code: 'SCORE_UNIT_MISMATCH',
      field: 'academic_score',
      message: `Portal expects percentage (0–100), received CGPA "${profile.scoreValue}".`,
      severity: 'error',
    });
    mappedPayload.academic_score = `${convertedPct}% (Converted from ${profile.scoreValue} CGPA)`;
    recoveries.push({
      issueCode: 'SCORE_UNIT_MISMATCH',
      field: 'academic_score',
      beforeValue: `${profile.scoreValue} CGPA`,
      afterValue: `${convertedPct}%`,
      resolutionNote: 'Applied standard UGC 9.5x conversion formula and re-validated against cutoff.',
    });
  } else {
    mappedPayload.academic_score = `${getNormalizedPercentage(profile)}%`;
  }

  // 2. IFSC normalization recovery
  if (scholarship.portalSchema.strictIfscUppercase && rawIfsc !== normalizeIfsc(rawIfsc)) {
    const fixedIfsc = normalizeIfsc(rawIfsc);
    issues.push({
      code: 'IFSC_FORMAT_INVALID',
      field: 'bank_ifsc',
      message: `Portal rejected non-canonical IFSC "${rawIfsc}" (must be uppercase, no spaces).`,
      severity: 'error',
    });
    mappedPayload.bank_ifsc = fixedIfsc;
    recoveries.push({
      issueCode: 'IFSC_FORMAT_INVALID',
      field: 'bank_ifsc',
      beforeValue: rawIfsc,
      afterValue: fixedIfsc,
      resolutionNote: 'Normalized IFSC to strict uppercase 11-character RBI format.',
    });
  } else {
    mappedPayload.bank_ifsc = normalizeIfsc(rawIfsc);
  }

  // 3. Bank account whitespace sanitization
  const cleanAcct = mappedPayload.bank_account_number.replace(/\s+/g, '');
  if (cleanAcct !== mappedPayload.bank_account_number) {
    issues.push({
      code: 'ACCOUNT_WHITESPACE',
      field: 'bank_account_number',
      message: 'Account number contained spaces rejected by DBT validator.',
      severity: 'warning',
    });
    recoveries.push({
      issueCode: 'ACCOUNT_WHITESPACE',
      field: 'bank_account_number',
      beforeValue: mappedPayload.bank_account_number,
      afterValue: cleanAcct,
      resolutionNote: 'Stripped whitespace from bank account number.',
    });
    mappedPayload.bank_account_number = cleanAcct;
  }

  // Gather attached docs
  const attachedDocs: Array<{ label: string; fileName: string; source: string }> = [];
  if (profile.documents.identity) {
    attachedDocs.push({
      label: `Identity (${profile.documents.identity.docType})`,
      fileName: profile.documents.identity.fileName,
      source: 'Stage 1 Vault',
    });
  }
  if (profile.documents.academic) {
    attachedDocs.push({
      label: `Academic (${profile.documents.academic.docType})`,
      fileName: profile.documents.academic.fileName,
      source: 'Stage 1 Vault',
    });
  }
  if (profile.documents.income) {
    attachedDocs.push({
      label: 'Family Income Certificate',
      fileName: profile.documents.income.fileName,
      source: 'Stage 1 Vault',
    });
  }
  if (profile.documents.domicile) {
    attachedDocs.push({
      label: 'Domicile Certificate',
      fileName: profile.documents.domicile.fileName,
      source: 'Stage 1 Vault',
    });
  }
  if (profile.category !== 'General' && profile.documents.category) {
    attachedDocs.push({
      label: `Category (${profile.category})`,
      fileName: profile.documents.category.fileName,
      source: 'Stage 1 Vault',
    });
  }

  for (const req of scholarship.gapRequirements) {
    if (req.kind === 'extraDoc') {
      const docKey = req.docId || req.id;
      const uploaded = gapData.extraDocs[docKey];
      if (uploaded) {
        attachedDocs.push({
          label: req.label,
          fileName: uploaded.fileName,
          source: 'Stage 3 Gap Collector',
        });
      }
    }
  }

  const hasValidIfsc = isValidIfsc(mappedPayload.bank_ifsc);
  const status: PreparedApplication['status'] = hasValidIfsc ? 'awaiting_approval' : 'blocked';

  return {
    scholarshipId: scholarship.id,
    scholarshipName: scholarship.name,
    provider: scholarship.provider,
    portalUrl: scholarship.portalSchema.portalUrl,
    awardLabel: scholarship.awardLabel,
    status,
    mappedPayload,
    attachedDocs,
    validationIssuesFound: issues,
    autonomousRecoveries: recoveries,
    humanApproved: false,
    declarationAccepted: false,
  };
}

/**
 * Finalizes submission on the Sandboxed Portal ONLY if explicit human approval
 * and declaration acceptance have been recorded.
 */
export function submitApprovedPortalApplication(app: PreparedApplication): PreparedApplication {
  if (!app.humanApproved || !app.declarationAccepted) {
    throw new Error(
      `Approval gate violation: ${app.scholarshipName} requires explicit student approval and declaration acceptance before submission.`
    );
  }
  if (!isValidIfsc(app.mappedPayload.bank_ifsc || '')) {
    throw new Error(`Portal validation failed: Invalid IFSC code for ${app.scholarshipName}.`);
  }

  const now = new Date().toISOString();
  const shortId = app.scholarshipId
    .split('-')
    .map((p) => p[0]?.toUpperCase() || 'X')
    .join('');
  const deterministicSuffix = Math.abs(
    app.scholarshipId.split('').reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
  )
    .toString()
    .slice(0, 5)
    .padStart(5, '0');

  return {
    ...app,
    status: 'submitted',
    trackingId: `EB-2026-${shortId}-${deterministicSuffix}`,
    submittedAt: now,
    portalReceiptHash: `sha256:${shortId.toLowerCase()}9f4c2e${deterministicSuffix}`,
  };
}
