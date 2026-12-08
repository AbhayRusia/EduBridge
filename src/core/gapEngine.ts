import type {
  CollectedGapData,
  GapRequirement,
  Scholarship,
  ScholarshipGapAnalysis,
  StudentProfile,
} from '../types/edubridge';
import { countWords, isValidEmail, isValidIfsc, sanitizeText } from './sanitizer';

export function createInitialGapData(profile?: StudentProfile): CollectedGapData {
  return {
    banking: {
      accountHolderName: profile?.fullName || '',
      accountNumber: '',
      ifscCode: '',
      bankName: '',
    },
    fees: {
      annualTuitionFeeINR: '',
      hostelFeeINR: '',
      existingAidINR: '0',
    },
    institution: {
      aisheCode: '',
      nodalOfficerEmail: '',
      enrollmentNumber: '',
    },
    shortAnswers: {},
    extraDocs: {},
  };
}

export function isBankingComplete(banking: CollectedGapData['banking']): boolean {
  return (
    sanitizeText(banking.accountHolderName, 120).length >= 2 &&
    sanitizeText(banking.accountNumber, 24).replace(/\s+/g, '').length >= 9 &&
    isValidIfsc(banking.ifscCode) &&
    sanitizeText(banking.bankName, 80).length >= 2
  );
}

export function isFeesComplete(fees: CollectedGapData['fees']): boolean {
  const tuition = Number(fees.annualTuitionFeeINR);
  return Number.isFinite(tuition) && tuition > 0;
}

export function isInstitutionComplete(inst: CollectedGapData['institution']): boolean {
  return (
    sanitizeText(inst.aisheCode, 30).length >= 4 &&
    isValidEmail(inst.nodalOfficerEmail) &&
    sanitizeText(inst.enrollmentNumber, 40).length >= 4
  );
}

export function isRequirementSatisfied(
  scholarshipId: string,
  req: GapRequirement,
  gapData: CollectedGapData
): boolean {
  switch (req.kind) {
    case 'banking':
      return isBankingComplete(gapData.banking);
    case 'fees':
      return isFeesComplete(gapData.fees);
    case 'institution':
      return isInstitutionComplete(gapData.institution);
    case 'shortAnswer': {
      const key = `${scholarshipId}::${req.id}`;
      const entry = gapData.shortAnswers[key];
      if (!entry) return false;
      const wc = countWords(entry.answer);
      const min = req.minWords ?? 25;
      const max = req.maxWords ?? 400;
      return wc >= min && wc <= max;
    }
    case 'extraDoc': {
      const docKey = req.docId || req.id;
      return Boolean(gapData.extraDocs[docKey]);
    }
  }
}

export function analyzeScholarshipGaps(
  profile: StudentProfile,
  selectedScholarships: Scholarship[],
  gapData: CollectedGapData
): {
  analyses: ScholarshipGapAnalysis[];
  needsBanking: boolean;
  needsFees: boolean;
  needsInstitution: boolean;
  uniqueExtraDocs: GapRequirement[];
  allEssays: Array<{ scholarship: Scholarship; requirement: GapRequirement }>;
  allReady: boolean;
} {
  const reusedFromStage1: string[] = [];
  if (profile.fullName) reusedFromStage1.push('Personal & Contact Profile');
  if (profile.institutionName) reusedFromStage1.push(`Academic Record (${profile.scoreValue} ${profile.scoreType})`);
  if (profile.documents.identity) reusedFromStage1.push(`Identity Proof (${profile.documents.identity.docType})`);
  if (profile.documents.academic) reusedFromStage1.push(`Academic Proof (${profile.documents.academic.docType})`);
  if (profile.documents.income) reusedFromStage1.push('Family Income Certificate');
  if (profile.documents.domicile) reusedFromStage1.push(`Domicile (${profile.domicileState})`);
  if (profile.documents.category) reusedFromStage1.push(`Category Proof (${profile.category})`);

  let needsBanking = false;
  let needsFees = false;
  let needsInstitution = false;
  const docMap = new Map<string, GapRequirement>();
  const allEssays: Array<{ scholarship: Scholarship; requirement: GapRequirement }> = [];

  const analyses: ScholarshipGapAnalysis[] = selectedScholarships.map((sch) => {
    const missingItems: GapRequirement[] = [];
    let satisfiedCount = 0;

    for (const req of sch.gapRequirements) {
      if (req.kind === 'banking') needsBanking = true;
      if (req.kind === 'fees') needsFees = true;
      if (req.kind === 'institution') needsInstitution = true;
      if (req.kind === 'extraDoc') {
        const docKey = req.docId || req.id;
        if (!docMap.has(docKey)) docMap.set(docKey, req);
      }
      if (req.kind === 'shortAnswer') {
        allEssays.push({ scholarship: sch, requirement: req });
      }

      if (isRequirementSatisfied(sch.id, req, gapData)) {
        satisfiedCount += 1;
      } else {
        missingItems.push(req);
      }
    }

    const total = Math.max(1, sch.gapRequirements.length);
    const completionPercent = Math.round((satisfiedCount / total) * 100);

    return {
      scholarshipId: sch.id,
      scholarshipName: sch.name,
      reusedFromStage1,
      missingItems,
      completionPercent,
      readyForExecution: missingItems.length === 0,
    };
  });

  return {
    analyses,
    needsBanking,
    needsFees,
    needsInstitution,
    uniqueExtraDocs: Array.from(docMap.values()),
    allEssays,
    allReady: analyses.length > 0 && analyses.every((a) => a.readyForExecution),
  };
}

export function generateGroundedSopDraft(
  profile: StudentProfile,
  scholarship: Scholarship,
  requirement: GapRequirement
): string {
  const scorePhrase = `${profile.scoreValue} ${profile.scoreType}`;
  const tagsPhrase =
    profile.specialTags.length > 0
      ? `As a ${profile.specialTags.join(' and ').toLowerCase()}, `
      : '';

  return (
    `I am currently pursuing ${profile.degreeProgram} in ${profile.branchStream} (${profile.currentYearOrSem}) at ${profile.institutionName}, ` +
    `maintaining an academic standing of ${scorePhrase}. ${tagsPhrase}my family's annual income of ₹${profile.annualFamilyIncomeLPA} LPA ` +
    `makes sustained financial support critical to completing my degree without interruption or educational debt. ` +
    `Receiving the ${scholarship.name} (${scholarship.awardLabel}) directly addresses my academic and living expenses while enabling me to focus on applied coursework, projects, and peer mentoring in ${profile.branchStream}. ` +
    `Specifically regarding "${requirement.label}", I am committed to upholding the academic standards of ${scholarship.provider} and using my technical training to contribute measurable social and engineering impact in ${profile.domicileState} and across India.`
  );
}
