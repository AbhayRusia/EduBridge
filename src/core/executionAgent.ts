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
 * Formats and checks a student's application preparation pack so they can
 * copy clean details and submit directly on the scholarship's official website:
 * 1. Reuses Stage 1 profile & Stage 3 gap details into the provider's field list.
 * 2. Detects common formatting issues (e.g., CGPA vs %, lowercase IFSC, spaces).
 * 3. Normalizes fixable fields automatically and logs before -> after formatting fixes.
 * 4. Returns status 'ready_to_apply' or 'preparing' — never submits on a student's behalf.
 */
export function prepareAndValidateForPortal(
  profile: StudentProfile,
  scholarship: Scholarship,
  gapData: CollectedGapData
): PreparedApplication {
  const issues: PortalValidationIssue[] = [];
  const recoveries: AutonomousRecovery[] = [];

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

  // 1. Score format check (CGPA vs Percentage)
  if (scholarship.portalSchema.requiresPercentage && profile.scoreType === 'CGPA') {
    const convertedPct = cgpaToPercentage(profile.scoreValue);
    issues.push({
      code: 'SCORE_UNIT_MISMATCH',
      field: 'academic_score',
      message: `Official portal expects percentage (0–100), received CGPA "${profile.scoreValue}".`,
      severity: 'error',
    });
    mappedPayload.academic_score = `${convertedPct}% (Converted from ${profile.scoreValue} CGPA)`;
    recoveries.push({
      issueCode: 'SCORE_UNIT_MISMATCH',
      field: 'academic_score',
      beforeValue: `${profile.scoreValue} CGPA`,
      afterValue: `${convertedPct}%`,
      resolutionNote: 'Applied standard UGC 9.5x conversion so you have the exact percentage ready.',
    });
  } else {
    mappedPayload.academic_score = `${getNormalizedPercentage(profile)}%`;
  }

  // 2. IFSC normalization
  if (scholarship.portalSchema.strictIfscUppercase && rawIfsc !== normalizeIfsc(rawIfsc)) {
    const fixedIfsc = normalizeIfsc(rawIfsc);
    issues.push({
      code: 'IFSC_FORMAT_INVALID',
      field: 'bank_ifsc',
      message: `IFSC "${rawIfsc}" should be uppercase with no spaces for DBT validation.`,
      severity: 'error',
    });
    mappedPayload.bank_ifsc = fixedIfsc;
    recoveries.push({
      issueCode: 'IFSC_FORMAT_INVALID',
      field: 'bank_ifsc',
      beforeValue: rawIfsc,
      afterValue: fixedIfsc,
      resolutionNote: 'Formatted IFSC to uppercase 11-character RBI format.',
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
      message: 'Account number contained spaces that official DBT forms reject.',
      severity: 'warning',
    });
    recoveries.push({
      issueCode: 'ACCOUNT_WHITESPACE',
      field: 'bank_account_number',
      beforeValue: mappedPayload.bank_account_number,
      afterValue: cleanAcct,
      resolutionNote: 'Removed spaces from bank account number.',
    });
    mappedPayload.bank_account_number = cleanAcct;
  }

  // Gather attached checklist docs
  const attachedDocs: Array<{ label: string; fileName: string; source: string }> = [];
  if (profile.documents.identity) {
    attachedDocs.push({
      label: `Identity (${profile.documents.identity.docType})`,
      fileName: profile.documents.identity.fileName,
      source: 'Profile Vault',
    });
  }
  if (profile.documents.academic) {
    attachedDocs.push({
      label: `Academic (${profile.documents.academic.docType})`,
      fileName: profile.documents.academic.fileName,
      source: 'Profile Vault',
    });
  }
  if (profile.documents.income) {
    attachedDocs.push({
      label: 'Family Income Certificate',
      fileName: profile.documents.income.fileName,
      source: 'Profile Vault',
    });
  }
  if (profile.documents.domicile) {
    attachedDocs.push({
      label: 'Domicile Certificate',
      fileName: profile.documents.domicile.fileName,
      source: 'Profile Vault',
    });
  }
  if (profile.category !== 'General' && profile.documents.category) {
    attachedDocs.push({
      label: `Category (${profile.category})`,
      fileName: profile.documents.category.fileName,
      source: 'Profile Vault',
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
          source: 'Extra Checklist',
        });
      }
    }
  }

  const hasValidIfsc = isValidIfsc(mappedPayload.bank_ifsc);
  const readyForPortal = hasValidIfsc;
  const status: PreparedApplication['status'] = readyForPortal ? 'ready_to_apply' : 'preparing';

  return {
    scholarshipId: scholarship.id,
    scholarshipName: scholarship.name,
    provider: scholarship.provider,
    portalUrl: scholarship.portalSchema.portalUrl,
    awardLabel: scholarship.awardLabel,
    status,
    readyForPortal,
    mappedPayload,
    attachedDocs,
    validationIssuesFound: issues,
    autonomousRecoveries: recoveries,
  };
}
