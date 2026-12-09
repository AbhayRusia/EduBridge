import type {
  BatchSelectionResult,
  CriterionCheck,
  MatchResult,
  Scholarship,
  StudentProfile,
} from '../types/edubridge';
import { getNormalizedPercentage } from './sanitizer';

/**
 * Evaluates a single scholarship against the student's Stage 1 profile,
 * producing an eligibility boolean, transparent criteria breakdown, fit score,
 * and estimated selection probability.
 */
export function evaluateScholarship(
  profile: StudentProfile,
  scholarship: Scholarship
): MatchResult {
  const criteriaBreakdown: CriterionCheck[] = [];
  const studentPct = getNormalizedPercentage(profile);
  const { eligibility } = scholarship;

  // 1. Academic Score Check
  const scorePass = studentPct >= eligibility.minScorePercent;
  criteriaBreakdown.push({
    criterion: 'Academic Score',
    status: scorePass ? 'pass' : 'fail',
    detail: scorePass
      ? `${studentPct}% meets minimum ${eligibility.minScorePercent}%`
      : `${studentPct}% is below minimum ${eligibility.minScorePercent}%`,
  });

  // 2. Family Income Ceiling
  const incomePass = profile.annualFamilyIncomeLPA <= eligibility.maxIncomeLPA;
  criteriaBreakdown.push({
    criterion: 'Family Income Ceiling',
    status: incomePass ? 'pass' : 'fail',
    detail: incomePass
      ? `₹${profile.annualFamilyIncomeLPA} LPA is within ₹${eligibility.maxIncomeLPA} LPA cap`
      : `₹${profile.annualFamilyIncomeLPA} LPA exceeds ₹${eligibility.maxIncomeLPA} LPA cap`,
  });

  // 3. Social Category & Certificate Check
  const categoryAllowed = eligibility.allowedCategories.includes(profile.category);
  const needsCert = profile.category !== 'General';
  const hasCert = Boolean(profile.documents.category);
  const categoryPass = categoryAllowed && (!needsCert || hasCert);
  criteriaBreakdown.push({
    criterion: 'Category & Verification',
    status: categoryPass ? 'pass' : categoryAllowed ? 'partial' : 'fail',
    detail: !categoryAllowed
      ? `${profile.category} not in eligible categories (${eligibility.allowedCategories.join(', ')})`
      : needsCert && !hasCert
        ? `${profile.category} eligible, but Category Certificate missing`
        : `${profile.category} verified`,
  });

  // 4. Education Level
  const levelPass = eligibility.allowedEducationLevels.includes(profile.educationLevel);
  criteriaBreakdown.push({
    criterion: 'Education Level',
    status: levelPass ? 'pass' : 'fail',
    detail: levelPass
      ? `${profile.educationLevel} eligible`
      : `Requires ${eligibility.allowedEducationLevels.join(' / ')}`,
  });

  // 5. Gender constraint (if any)
  let genderPass = true;
  if (eligibility.allowedGenders && eligibility.allowedGenders.length > 0) {
    genderPass = eligibility.allowedGenders.includes(profile.gender);
    criteriaBreakdown.push({
      criterion: 'Gender Eligibility',
      status: genderPass ? 'pass' : 'fail',
      detail: genderPass
        ? `${profile.gender} meets targeted cohort criteria`
        : `Restricted to ${eligibility.allowedGenders.join(', ')}`,
    });
  }

  // 6. Domicile State (if any)
  let domicilePass = true;
  if (eligibility.requiredDomicileStates && eligibility.requiredDomicileStates.length > 0) {
    domicilePass = eligibility.requiredDomicileStates.some(
      (s) => s.toLowerCase() === profile.domicileState.trim().toLowerCase()
    );
    criteriaBreakdown.push({
      criterion: 'Home Domicile State',
      status: domicilePass ? 'pass' : 'fail',
      detail: domicilePass
        ? `${profile.domicileState} domicile matches state grant`
        : `Requires ${eligibility.requiredDomicileStates.join(', ')} domicile (yours: ${profile.domicileState})`,
    });
  }

  // 7. Special Criteria Tags (if required)
  let specialPass = true;
  if (eligibility.requiredSpecialTags && eligibility.requiredSpecialTags.length > 0) {
    specialPass = eligibility.requiredSpecialTags.every((t) => profile.specialTags.includes(t));
    criteriaBreakdown.push({
      criterion: 'Special Criteria',
      status: specialPass ? 'pass' : 'fail',
      detail: specialPass
        ? `Matches tag: ${eligibility.requiredSpecialTags.join(', ')}`
        : `Requires tag: ${eligibility.requiredSpecialTags.join(', ')}`,
    });
  }

  // 8. PwD Priority (if scholarship is PwD-exclusive)
  let pwdPass = true;
  if (eligibility.pwdPriority) {
    pwdPass = profile.pwdStatus;
    criteriaBreakdown.push({
      criterion: 'PwD Status',
      status: pwdPass ? 'pass' : 'fail',
      detail: pwdPass ? 'Benchmark PwD criteria satisfied' : 'Reserved for PwD applicants',
    });
  }

  const hardEligible =
    scorePass &&
    incomePass &&
    categoryAllowed &&
    levelPass &&
    genderPass &&
    domicilePass &&
    specialPass &&
    pwdPass;

  // Compute nuanced Fit Score (0–100)
  let fitScore = 0;
  if (hardEligible) {
    const scoreMargin = Math.min(20, Math.max(0, studentPct - eligibility.minScorePercent));
    const incomeHeadroom =
      eligibility.maxIncomeLPA > 0
        ? Math.max(0, 1 - profile.annualFamilyIncomeLPA / eligibility.maxIncomeLPA) * 18
        : 10;
    const branchMatch = eligibility.preferredBranches?.some((b) =>
      profile.branchStream.toLowerCase().includes(b.toLowerCase())
    )
      ? 12
      : eligibility.preferredBranches
        ? 2
        : 8;
    const prefMatch = profile.preferredTypes.includes(scholarship.category) ? 8 : 2;
    const certBonus = !needsCert || hasCert ? 7 : 0;

    fitScore = Math.round(Math.min(99, 48 + scoreMargin * 0.9 + incomeHeadroom + branchMatch + prefMatch + certBonus));
  } else {
    const passedCount = criteriaBreakdown.filter((c) => c.status === 'pass').length;
    fitScore = Math.round((passedCount / Math.max(1, criteriaBreakdown.length)) * 45);
  }

  const probabilityScore = hardEligible
    ? Math.round(Math.min(95, scholarship.baseSelectionRate * 75 + (fitScore - 50) * 0.55))
    : 0;

  const expectedValueINR = hardEligible
    ? Math.round(scholarship.awardAmountINR * (probabilityScore / 100))
    : 0;

  const failedReasons = criteriaBreakdown
    .filter((c) => c.status === 'fail')
    .map((c) => c.detail);

  const explanation = hardEligible
    ? `Strong ${fitScore}% profile fit (${probabilityScore}% estimated selection odds). ${
        eligibility.preferredBranches?.some((b) =>
          profile.branchStream.toLowerCase().includes(b.toLowerCase())
        )
          ? `Directly aligns with ${profile.branchStream}. `
          : ''
      }Award: ${scholarship.awardLabel}.`
    : `Not eligible: ${failedReasons.join('; ')}.`;

  return {
    scholarship,
    eligible: hardEligible,
    fitScore,
    probabilityScore,
    expectedValueINR,
    explanation,
    criteriaBreakdown,
    recommendedByAgent: false,
    recommendationReason: '',
  };
}

/**
 * Runs the autonomous scholarship matching and portfolio batch-selection algorithm.
 * Balances high-impact grants and high-probability scholarships while enforcing
 * exclusivity group rules and the student's application budget.
 */
export function runAutonomousBatchSelection(
  profile: StudentProfile,
  catalog: Scholarship[]
): BatchSelectionResult {
  const maxBatch = Math.max(1, Math.min(25, profile.maxAutoApplyCount || 6));
  const evaluated = catalog.map((sch) => evaluateScholarship(profile, sch));

  // Sort eligible first by composite strategic score (expected value + fit + urgency), ineligible after
  const sorted = [...evaluated].sort((a, b) => {
    if (a.eligible !== b.eligible) return a.eligible ? -1 : 1;
    const scoreA = a.expectedValueINR / 1000 + a.fitScore * 1.4 + (35 - Math.min(35, a.scholarship.daysLeft)) * 0.6;
    const scoreB = b.expectedValueINR / 1000 + b.fitScore * 1.4 + (35 - Math.min(35, b.scholarship.daysLeft)) * 0.6;
    return scoreB - scoreA;
  });

  const selectedIds: string[] = [];
  const usedCentralOrStateGroups = new Set<string>();

  for (const item of sorted) {
    if (!item.eligible) continue;
    if (selectedIds.length >= maxBatch) break;

    const group = item.scholarship.exclusivityGroup;
    if (group !== 'independent' && usedCentralOrStateGroups.has(group)) {
      item.conflictWarning = `Shares "${group}" exclusivity rules with an already selected higher-value scholarship.`;
      continue;
    }

    item.recommendedByAgent = true;
    const strategyRole =
      item.scholarship.awardAmountINR >= 100000
        ? 'High-Impact Anchor'
        : item.probabilityScore >= 75
          ? 'High-Probability Core'
          : 'Balanced Fit';

    item.recommendationReason = `${strategyRole}: ${item.fitScore}% fit, ${item.probabilityScore}% odds, expected value ₹${item.expectedValueINR.toLocaleString('en-IN')}.`;
    selectedIds.push(item.scholarship.id);

    if (group !== 'independent') {
      usedCentralOrStateGroups.add(group);
    }
  }

  const recommendedItems = sorted.filter((m) => selectedIds.includes(m.scholarship.id));
  const totalPotentialAwardINR = recommendedItems.reduce(
    (sum, item) => sum + item.scholarship.awardAmountINR,
    0
  );
  const estimatedManualMinutesSaved = recommendedItems.reduce(
    (sum, item) => sum + item.scholarship.estimatedEffortMinutes,
    0
  );

  const eligibleCount = sorted.filter((m) => m.eligible).length;
  const agentStrategySummary =
    recommendedItems.length > 0
      ? `Evaluated ${catalog.length} scholarships, verified ${eligibleCount} eligible matches, enforced central/state exclusivity constraints, and selected an optimal portfolio of ${recommendedItems.length} scholarships combining high-probability safety awards with high-impact fellowships (₹${totalPotentialAwardINR.toLocaleString('en-IN')} total upside).`
      : `Evaluated ${catalog.length} scholarships; 0 met all hard eligibility constraints. Adjust profile details or criteria to unlock matches.`;

  return {
    matches: sorted,
    recommendedIds: selectedIds,
    agentStrategySummary,
    totalPotentialAwardINR,
    estimatedManualMinutesSaved,
  };
}
