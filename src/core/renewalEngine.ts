import type { RenewalRecord, Scholarship, StudentProfile } from '../types/edubridge';

export function createInitialRenewalRecord(
  profile: StudentProfile,
  scholarship: Scholarship
): RenewalRecord {
  const initialCGPA =
    profile.scoreType === 'CGPA'
      ? profile.scoreValue
      : Number((profile.scoreValue / 9.5).toFixed(2));

  const record: RenewalRecord = {
    scholarshipId: scholarship.id,
    scholarshipName: scholarship.name,
    awardAmountINR: scholarship.awardAmountINR,
    timelineMonth: 0,
    latestCGPA: initialCGPA,
    promotedToYear: 'Next Academic Year (Promoted)',
    backlogsCount: 0,
    updatedIncomeLPA: profile.annualFamilyIncomeLPA,
    docsUploaded: {
      latestMarksheet: false,
      updatedIncomeCert: false,
      bonafideContinuation: false,
    },
    eligibilityStatus: 'eligible',
    agentGuidance: [],
    renewalSubmitted: false,
  };

  return evaluateRenewalRecord(record, scholarship);
}

export function evaluateRenewalRecord(
  record: RenewalRecord,
  scholarship: Scholarship
): RenewalRecord {
  const policy = scholarship.renewalPolicy;
  const guidance: string[] = [];

  if (!policy.renewable) {
    return {
      ...record,
      eligibilityStatus: 'ineligible',
      agentGuidance: [
        `${scholarship.name} is a one-time flagship fellowship and does not have a year-2 renewal cycle.`,
        'EduBridge recommends keeping your Stage 1 profile updated for alumni mentorship and alternative Year-2 scholarships.',
      ],
    };
  }

  const cgpaOk = record.latestCGPA >= policy.minRenewalCGPA;
  const incomeOk = record.updatedIncomeLPA <= policy.maxRenewalIncomeLPA;
  const backlogOk = record.backlogsCount === 0;
  const allDocsUploaded =
    record.docsUploaded.latestMarksheet &&
    record.docsUploaded.updatedIncomeCert &&
    record.docsUploaded.bonafideContinuation;

  if (!cgpaOk) {
    guidance.push(
      `CGPA Alert: Current ${record.latestCGPA} CGPA is below the ${policy.minRenewalCGPA} minimum renewal threshold. Attach faculty explanation / improvement plan or request exception review.`
    );
  } else {
    guidance.push(
      `CGPA Verified: ${record.latestCGPA} meets the >= ${policy.minRenewalCGPA} renewal requirement.`
    );
  }

  if (!incomeOk) {
    guidance.push(
      `Income Ceiling Exceeded: Updated ₹${record.updatedIncomeLPA} LPA exceeds ₹${policy.maxRenewalIncomeLPA} LPA cap.`
    );
  }

  if (!backlogOk) {
    guidance.push(
      `Backlog Warning: ${record.backlogsCount} active backlog(s) reported; clear supplementary exam before final renewal verification.`
    );
  }

  if (!allDocsUploaded) {
    const missing: string[] = [];
    if (!record.docsUploaded.latestMarksheet) missing.push('Latest Semester Marksheet');
    if (!record.docsUploaded.updatedIncomeCert) missing.push('Updated Income Certificate');
    if (!record.docsUploaded.bonafideContinuation) missing.push('Bonafide Continuation Proof');
    guidance.push(`Pending Renewal Documents: ${missing.join(', ')}.`);
  } else {
    guidance.push('All 3 next-year renewal documents are checked off and ready for you to submit on the official portal.');
  }

  let eligibilityStatus: RenewalRecord['eligibilityStatus'] = 'eligible';
  if (!incomeOk) {
    eligibilityStatus = 'ineligible';
  } else if (!cgpaOk || !backlogOk) {
    eligibilityStatus = 'needs_review';
  }

  return {
    ...record,
    eligibilityStatus,
    agentGuidance: guidance,
  };
}

export function getRenewalNotificationBanner(record: RenewalRecord, scholarship: Scholarship): {
  level: 'info' | 'warning' | 'urgent' | 'success';
  headline: string;
  subtext: string;
} {
  if (record.renewalSubmitted) {
    return {
      level: 'success',
      headline: 'Year-2 Renewal Checklist Marked Ready (Apply on Official Portal)',
      subtext: `Your documents and CGPA checks for ${scholarship.name} are saved in EduBridge. Open the official portal to submit your actual renewal.`,
    };
  }
  if (!scholarship.renewalPolicy.renewable) {
    return {
      level: 'info',
      headline: 'One-Time Fellowship Completed',
      subtext: scholarship.renewalPolicy.notes,
    };
  }
  switch (record.timelineMonth) {
    case 0:
      return {
        level: 'info',
        headline: 'Self-Reported Award — Renewal Reminders Armed',
        subtext: `Based on your recorded award, reminders are set for ~${scholarship.renewalPolicy.renewalWindowMonthsAfterAward} months ahead. Use "Simulate Next Year Renewal Window" to preview alerts.`,
      };
    case 9:
      return {
        level: 'info',
        headline: 'Upcoming Renewal Reminder (T-60 Days)',
        subtext: `Start collecting your ${scholarship.renewalPolicy.requiredDocs.join(', ')}.`,
      };
    case 11:
      return {
        level: 'warning',
        headline: 'Renewal Window Reminder — Action Needed on Official Portal',
        subtext: `Confirm your latest marksheet, >= ${scholarship.renewalPolicy.minRenewalCGPA} CGPA, and apply on the official website.`,
      };
    case 12:
      return {
        level: 'urgent',
        headline: 'URGENT: Renewal Window Closes in 7 Days',
        subtext: 'Complete document verification immediately to prevent ₹' + scholarship.awardAmountINR.toLocaleString('en-IN') + ' disbursement lapse.',
      };
  }
}
