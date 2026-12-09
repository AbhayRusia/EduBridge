import type { StudentProfile } from '../types/edubridge';

/**
 * Strips HTML tags and ASCII control characters to prevent injection/XSS
 * and enforces an optional length ceiling.
 */
export function sanitizeText(value: string, maxLength = 2000): string {
  if (typeof value !== 'string') return '';
  const withoutTags = value.replace(/<[^>]*>/g, '');
  const withoutControl = withoutTags.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  return withoutControl.trim().slice(0, maxLength);
}

/**
 * Normalizes an Indian IFSC code by trimming whitespace and uppercasing.
 */
export function normalizeIfsc(ifsc: string): string {
  return sanitizeText(ifsc, 20).replace(/\s+/g, '').toUpperCase();
}

export function isValidIfsc(ifsc: string): boolean {
  return /^[A-Z]{4}0[A-Z0-9]{6}$/.test(normalizeIfsc(ifsc));
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sanitizeText(email, 160));
}

export function cgpaToPercentage(cgpa: number): number {
  const clamped = Math.max(0, Math.min(10, Number.isFinite(cgpa) ? cgpa : 0));
  return Math.min(100, Number((clamped * 9.5).toFixed(2)));
}

export function getNormalizedPercentage(profile: Pick<StudentProfile, 'scoreType' | 'scoreValue'>): number {
  if (profile.scoreType === 'CGPA') {
    return cgpaToPercentage(profile.scoreValue);
  }
  return Math.max(0, Math.min(100, Number.isFinite(profile.scoreValue) ? profile.scoreValue : 0));
}

export function countWords(text: string): number {
  const trimmed = sanitizeText(text, 10000);
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter(Boolean).length;
}

export function validateOnboardingProfile(profile: StudentProfile): {
  valid: boolean;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};

  if (!sanitizeText(profile.fullName, 120)) errors.fullName = 'Full name is required.';
  if (!profile.dateOfBirth) errors.dateOfBirth = 'Date of birth is required.';
  if (!isValidEmail(profile.email)) errors.email = 'Valid email address is required.';
  if (sanitizeText(profile.phone, 24).length < 10) errors.phone = 'Valid 10+ digit phone number is required.';
  if (!sanitizeText(profile.currentCity, 80)) errors.currentCity = 'Current city/district is required.';
  if (!sanitizeText(profile.domicileState, 80)) errors.domicileState = 'Domicile state is required.';
  if (!sanitizeText(profile.institutionName, 160)) errors.institutionName = 'Institution name is required.';
  if (!sanitizeText(profile.degreeProgram, 80)) errors.degreeProgram = 'Degree program is required.';

  const pct = getNormalizedPercentage(profile);
  if (pct <= 0 || pct > 100) {
    errors.scoreValue = 'Enter a valid CGPA (0–10) or Percentage (0–100).';
  }
  if (!Number.isFinite(profile.annualFamilyIncomeLPA) || profile.annualFamilyIncomeLPA < 0) {
    errors.annualFamilyIncomeLPA = 'Enter a valid non-negative annual family income (in LPA).';
  }

  if (!profile.documents.identity) errors.docIdentity = 'Upload or attach an Identity Proof document.';
  if (!profile.documents.academic) errors.docAcademic = 'Upload or attach an Academic Proof document.';
  if (!profile.documents.income) errors.docIncome = 'Upload or attach a Family Income Certificate.';
  if (!profile.documents.domicile) errors.docDomicile = 'Upload or attach a Domicile Certificate.';
  if (profile.category !== 'General' && !profile.documents.category) {
    errors.docCategory = `Category Certificate is required for ${profile.category}.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function validateOnboardingStep(
  profile: StudentProfile,
  step: 1 | 2 | 3
): { valid: boolean; errors: Record<string, string> } {
  const errors: Record<string, string> = {};

  if (step === 1) {
    if (!sanitizeText(profile.fullName, 120)) errors.fullName = 'Full name is required.';
    if (!profile.dateOfBirth) errors.dateOfBirth = 'Date of birth is required.';
    if (!isValidEmail(profile.email)) errors.email = 'Valid email address is required.';
    if (sanitizeText(profile.phone, 24).length < 10) {
      errors.phone = 'Valid 10+ digit phone number is required.';
    }
    if (!sanitizeText(profile.currentCity, 80)) {
      errors.currentCity = 'Current city/district is required.';
    }
    if (!sanitizeText(profile.domicileState, 80)) {
      errors.domicileState = 'Domicile state is required.';
    }
  } else if (step === 2) {
    if (!sanitizeText(profile.institutionName, 160)) {
      errors.institutionName = 'Institution name is required.';
    }
    if (!sanitizeText(profile.degreeProgram, 80)) {
      errors.degreeProgram = 'Degree program is required.';
    }
    const pct = getNormalizedPercentage(profile);
    if (pct <= 0 || pct > 100) {
      errors.scoreValue = 'Enter a valid CGPA (0–10) or Percentage (0–100).';
    }
    if (!Number.isFinite(profile.annualFamilyIncomeLPA) || profile.annualFamilyIncomeLPA < 0) {
      errors.annualFamilyIncomeLPA = 'Enter a valid non-negative annual family income (in LPA).';
    }
  } else if (step === 3) {
    if (!profile.documents.identity) errors.docIdentity = 'Upload or attach an Identity Proof document.';
    if (!profile.documents.academic) errors.docAcademic = 'Upload or attach an Academic Proof document.';
    if (!profile.documents.income) errors.docIncome = 'Upload or attach a Family Income Certificate.';
    if (!profile.documents.domicile) errors.docDomicile = 'Upload or attach a Domicile Certificate.';
    if (profile.category !== 'General' && !profile.documents.category) {
      errors.docCategory = `Category Certificate is required for ${profile.category}.`;
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}
