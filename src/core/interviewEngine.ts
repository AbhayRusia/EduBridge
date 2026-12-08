import type {
  CollectedGapData,
  InterviewPrepPackage,
  MCQQuestion,
  Scholarship,
  StudentProfile,
  VideoScene,
} from '../types/edubridge';
import { getNormalizedPercentage, sanitizeText } from './sanitizer';

/**
 * Generates a grounded, deterministic Interview Prep Package tailored to the
 * student's actual Stage 1 profile and Stage 3 submitted answers.
 */
export function generateGroundedInterviewPrep(
  profile: StudentProfile,
  scholarship: Scholarship,
  gapData: CollectedGapData,
  roundNumber = 1
): InterviewPrepPackage {
  const round =
    scholarship.interviewRounds.find((r) => r.roundNumber === roundNumber) ||
    scholarship.interviewRounds[0] || {
      roundNumber: 1,
      title: 'Verification & Eligibility Review',
      format: 'HR & Need Verification' as const,
      durationMinutes: 15,
      focusAreas: ['Academic consistency', 'Financial need clarity', 'Future plans'],
    };

  const pct = getNormalizedPercentage(profile);
  const firstEssayEntry = Object.values(gapData.shortAnswers).find(
    (e) => e.scholarshipId === scholarship.id
  );
  const essaySnippet = firstEssayEntry
    ? sanitizeText(firstEssayEntry.answer, 180)
    : `Sustaining ${profile.degreeProgram} (${profile.branchStream}) at ${profile.institutionName} with ${profile.scoreValue} ${profile.scoreType}.`;

  const scenes: VideoScene[] = [
    {
      sceneNumber: 1,
      title: '30-Second Opening Pitch',
      durationSec: 12,
      visualHeadline: `Who You Are: ${profile.fullName}`,
      bulletPoints: [
        `${profile.degreeProgram} (${profile.branchStream}), ${profile.currentYearOrSem}`,
        `${profile.institutionName} · ${profile.scoreValue} ${profile.scoreType} (${pct}%)`,
        `Domicile: ${profile.domicileState} · Category: ${profile.category}`,
      ],
      narrationScript: `Start crisply: "Good morning panel. I am ${profile.fullName}, a ${profile.currentYearOrSem} ${profile.degreeProgram} student in ${profile.branchStream} at ${profile.institutionName}, currently holding ${profile.scoreValue} ${profile.scoreType}." Keep your tone calm, factual, and proud of your academic progress.`,
      coachingTip: 'Smile, maintain eye contact with the camera, and finish your introduction under 35 seconds.',
    },
    {
      sceneNumber: 2,
      title: 'Financial Need & Integrity Alignment',
      durationSec: 14,
      visualHeadline: `Grounded Context: ₹${profile.annualFamilyIncomeLPA} LPA`,
      bulletPoints: [
        `State exact declared family income: ₹${profile.annualFamilyIncomeLPA} LPA`,
        `Connect ${scholarship.awardLabel} directly to tuition/hostel continuity`,
        gapData.fees.annualTuitionFeeINR
          ? `Annual tuition benchmark: ₹${Number(gapData.fees.annualTuitionFeeINR).toLocaleString('en-IN')}`
          : 'Highlight zero hidden aid or consistent fee receipts',
      ],
      narrationScript: `When asked about financial need, stay consistent with your submitted application: explain your family income of ₹${profile.annualFamilyIncomeLPA} LPA respectfully, without exaggeration, and show how the ${scholarship.awardLabel} award frees you to focus on academics and projects.`,
      coachingTip: 'Panels cross-check numbers against your Income Certificate—never round wildly.',
    },
    {
      sceneNumber: 3,
      title: `Round ${round.roundNumber} Focus: ${round.title}`,
      durationSec: 14,
      visualHeadline: round.focusAreas.join(' · '),
      bulletPoints: [
        `Format: ${round.format} (${round.durationMinutes} mins)`,
        `Anchor answer to your essay: "${essaySnippet.slice(0, 95)}..."`,
        `Prepare 1 concrete academic/project example from ${profile.branchStream}`,
      ],
      narrationScript: `For ${round.title}, interviewers will probe ${round.focusAreas.join(', ')}. Bridge every answer back to what you submitted in your application and end with a clear goal for your graduation year ${profile.expectedGraduationYear}.`,
      coachingTip: 'Use the STAR structure (Situation, Task, Action, Result) for every project or challenge question.',
    },
    {
      sceneNumber: 4,
      title: 'Renewal & Long-Term Commitment',
      durationSec: 10,
      visualHeadline: 'Beyond Year 1: Accountability',
      bulletPoints: [
        scholarship.renewalPolicy.renewable
          ? `Renewal bar: >= ${scholarship.renewalPolicy.minRenewalCGPA} CGPA`
          : 'Flagship one-time cohort mentorship commitment',
        `Stay proactive with institution verification & academic milestones`,
        'Close with a thoughtful question for the panel',
      ],
      narrationScript: `Conclude strong by showing awareness of post-award accountability${
        scholarship.renewalPolicy.renewable
          ? `, including maintaining at least ${scholarship.renewalPolicy.minRenewalCGPA} CGPA for next-year renewal`
          : ''
      }. Thank the panel clearly.`,
      coachingTip: 'Never say "I have no questions"—ask about mentorship or alumni community expectations.',
    },
  ];

  const totalDurationSec = scenes.reduce((sum, s) => sum + s.durationSec, 0);

  const mcqs: MCQQuestion[] = [
    {
      id: `${scholarship.id}-q1`,
      question: `During verification, the panel asks for your declared annual family income and category. Which response matches your verified application?`,
      options: [
        `₹${profile.annualFamilyIncomeLPA} LPA under ${profile.category} category`,
        `₹${(profile.annualFamilyIncomeLPA + 3.5).toFixed(1)} LPA under General category`,
        `Prefer not to disclose during interview`,
        `Approximate estimate without matching the Income Certificate`,
      ],
      correctIndex: 0,
      explanation: `Interview panels strictly cross-check verbal answers against your submitted ${profile.category} and ₹${profile.annualFamilyIncomeLPA} LPA Income Certificate.`,
      groundingTag: 'Profile Consistency',
    },
    {
      id: `${scholarship.id}-q2`,
      question: `Your academic standing on the ${scholarship.provider} portal was submitted as ${pct}% (from ${profile.scoreValue} ${profile.scoreType}). How should you explain it?`,
      options: [
        `State ${profile.scoreValue} ${profile.scoreType} clearly and note it equals ${pct}% under standard conversion`,
        `Claim 99% to stand out from other candidates`,
        `Avoid mentioning your institution (${profile.institutionName})`,
        `Tell the panel you do not remember your previous exam score`,
      ],
      correctIndex: 0,
      explanation: `Being transparent about ${profile.scoreValue} ${profile.scoreType} (${pct}%) shows integrity and aligns with the portal's converted percentage field.`,
      groundingTag: 'Academic Recall',
    },
    {
      id: `${scholarship.id}-q3`,
      question: `What is the primary focus of Round ${round.roundNumber} ("${round.title}") for ${scholarship.name}?`,
      options: [
        round.focusAreas.join(', '),
        'Memorizing unrelated historical dates',
        'Negotiating a higher cash payout than the published award',
        'Submitting a brand-new identity proof from a different student',
      ],
      correctIndex: 0,
      explanation: `Round ${round.roundNumber} evaluates ${round.focusAreas.join(', ')} in a ${round.durationMinutes}-minute ${round.format}.`,
      groundingTag: 'Round Readiness',
    },
    {
      id: `${scholarship.id}-q4`,
      question: `If the panel asks how this ${scholarship.awardLabel} award helps your ${profile.branchStream} degree, which framing is strongest?`,
      options: [
        `Tie the funds directly to tuition/academic continuity at ${profile.institutionName} and your graduation roadmap (${profile.expectedGraduationYear})`,
        `Say you only applied because a portal listed it automatically`,
        `Focus exclusively on personal entertainment expenses`,
        `Give a vague one-word answer`,
      ],
      correctIndex: 0,
      explanation: `Panels reward clarity of purpose: linking financial relief to concrete academic milestones and ${profile.branchStream} goals demonstrates maturity.`,
      groundingTag: 'Thought Clarity',
    },
    {
      id: `${scholarship.id}-q5`,
      question: scholarship.renewalPolicy.renewable
        ? `What academic benchmark must you sustain next year to renew ${scholarship.name}?`
        : `Which statement accurately describes the continuation terms of ${scholarship.name}?`,
      options: scholarship.renewalPolicy.renewable
        ? [
            `Maintain at least ${scholarship.renewalPolicy.minRenewalCGPA} CGPA with updated marksheet & bonafide proof`,
            `No academic requirements exist after the first disbursement`,
            `CGPA can drop to 4.0 as long as income stays constant`,
            `Renewal happens automatically without submitting next-year documents`,
          ]
        : [
            `It is a one-time flagship award (${scholarship.awardLabel}) with summit/alumni engagement`,
            `It automatically renews for 10 years without review`,
            `It converts into a commercial bank loan after 6 months`,
            `It requires dropping out of ${profile.institutionName}`,
          ],
      correctIndex: 0,
      explanation: scholarship.renewalPolicy.renewable
        ? scholarship.renewalPolicy.notes
        : scholarship.renewalPolicy.notes,
      groundingTag: 'Policy & Renewal Awareness',
    },
  ];

  return {
    scholarshipId: scholarship.id,
    scholarshipName: scholarship.name,
    roundNumber: round.roundNumber,
    roundTitle: round.title,
    generatedBy: 'grounded-engine',
    videoGuide: {
      title: `${scholarship.name} — Round ${round.roundNumber} Video Prep Guide`,
      totalDurationSec,
      scenes,
    },
    pdfNotes: {
      executiveSummary: `Tailored Round ${round.roundNumber} (${round.format}, ${round.durationMinutes} min) preparation brief for ${profile.fullName} (${profile.degreeProgram} ${profile.branchStream}, ${profile.scoreValue} ${profile.scoreType}, ${profile.category}, ₹${profile.annualFamilyIncomeLPA} LPA).`,
      keyTalkingPoints: [
        `Lead with verified academic standing: ${profile.scoreValue} ${profile.scoreType} (${pct}%) at ${profile.institutionName}.`,
        `Anchor financial need accurately at ₹${profile.annualFamilyIncomeLPA} LPA (${profile.domicileState} domicile).`,
        `Highlight specific strengths: ${profile.specialTags.length ? profile.specialTags.join(', ') : profile.branchStream + ' coursework'}.`,
        `Emphasize how ${scholarship.awardLabel} accelerates graduation in ${profile.expectedGraduationYear}.`,
      ],
      applicationAlignment: [
        {
          topic: 'Academic & Portal Score',
          submittedHighlight: `${profile.scoreValue} ${profile.scoreType} -> ${pct}%`,
          panelAdvice: 'Be ready to discuss your strongest semester subject and one project you built.',
        },
        {
          topic: 'Submitted Statement / SOP',
          submittedHighlight: essaySnippet,
          panelAdvice: 'Mirror the same motivation and career trajectory verbally so the panel sees authenticity.',
        },
        {
          topic: 'Disbursement & Institution Verification',
          submittedHighlight: gapData.banking.bankName
            ? `${gapData.banking.bankName} (${gapData.banking.ifscCode})`
            : 'Verified DBT-ready student profile',
          panelAdvice: 'Confirm all uploaded certificates match original physical copies.',
        },
      ],
      likelyQuestions: [
        {
          question: `Tell us about your journey in ${profile.branchStream} and why you chose ${profile.institutionName}.`,
          suggestedApproach: `Connect your interest in ${profile.branchStream} to a tangible problem you want to solve by ${profile.expectedGraduationYear}.`,
        },
        {
          question: `How has your family managed educational expenses so far at ₹${profile.annualFamilyIncomeLPA} LPA?`,
          suggestedApproach: 'Be honest and grounded; show gratitude, budgeting discipline, and how this scholarship removes bottlenecks.',
        },
        {
          question: `What differentiates your candidacy for ${scholarship.name}?`,
          suggestedApproach: `Combine your ${pct}% academic consistency with ${profile.specialTags.join(' / ') || 'applied initiative'} and clear post-graduation goals.`,
        },
      ],
    },
    mcqs,
  };
}
