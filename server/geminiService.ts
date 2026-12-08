import { GoogleGenAI } from '@google/genai';
import type {
  CollectedGapData,
  GapRequirement,
  InterviewPrepPackage,
  Scholarship,
  StudentProfile,
} from '../src/types/edubridge';
import { generateGroundedSopDraft } from '../src/core/gapEngine';
import { generateGroundedInterviewPrep } from '../src/core/interviewEngine';
import { getNormalizedPercentage, sanitizeText } from '../src/core/sanitizer';

function getGeminiClient(): { ai: GoogleGenAI; model: string } | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash';
  return {
    ai: new GoogleGenAI({ apiKey }),
    model,
  };
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export async function draftSopWithGemini(
  profile: StudentProfile,
  scholarship: Scholarship,
  requirement: GapRequirement
): Promise<{ answer: string; source: 'gemini' | 'deterministic' }> {
  const client = getGeminiClient();
  if (!client) {
    return {
      answer: generateGroundedSopDraft(profile, scholarship, requirement),
      source: 'deterministic',
    };
  }

  const minWords = requirement.minWords ?? 45;
  const maxWords = requirement.maxWords ?? 180;
  const pct = getNormalizedPercentage(profile);

  const prompt = [
    `You are EduBridge, an ethical scholarship application co-pilot.`,
    `Draft a concise, authentic, first-person scholarship statement strictly grounded in the student's verified facts below.`,
    `Do NOT invent fake awards, fake publications, or exaggerated claims.`,
    `Word count MUST be between ${minWords} and ${maxWords} words. Output plain text only (no markdown headings).`,
    ``,
    `Student Profile:`,
    `- Name: ${sanitizeText(profile.fullName, 80)}`,
    `- Program: ${sanitizeText(profile.degreeProgram, 60)} in ${sanitizeText(profile.branchStream, 80)} (${sanitizeText(profile.currentYearOrSem, 40)})`,
    `- Institution: ${sanitizeText(profile.institutionName, 120)}`,
    `- Score: ${profile.scoreValue} ${profile.scoreType} (${pct}%)`,
    `- Category: ${profile.category}, Annual Family Income: INR ${profile.annualFamilyIncomeLPA} LPA`,
    `- Domicile: ${sanitizeText(profile.domicileState, 60)}`,
    `- Special Criteria Tags: ${profile.specialTags.join(', ') || 'None'}`,
    ``,
    `Scholarship: ${scholarship.name} (${scholarship.provider}, ${scholarship.awardLabel})`,
    `Question Prompt: ${requirement.label} — ${requirement.description}`,
  ].join('\n');

  try {
    const response = await client.ai.models.generateContent({
      model: client.model,
      contents: prompt,
      config: {
        temperature: 0.4,
      },
    });
    const text = sanitizeText(response.text || '', 3000);
    if (text.split(/\s+/).length >= Math.max(20, minWords - 10)) {
      return { answer: text, source: 'gemini' };
    }
  } catch (err) {
    console.warn('[EduBridge] Gemini SOP draft failed, falling back to grounded engine:', err);
  }

  return {
    answer: generateGroundedSopDraft(profile, scholarship, requirement),
    source: 'deterministic',
  };
}

export async function generateInterviewPrepWithGemini(
  profile: StudentProfile,
  scholarship: Scholarship,
  gapData: CollectedGapData,
  roundNumber = 1
): Promise<InterviewPrepPackage> {
  const baseline = generateGroundedInterviewPrep(profile, scholarship, gapData, roundNumber);
  const client = getGeminiClient();
  if (!client) {
    return baseline;
  }

  const prompt = [
    `You are EduBridge's Interview Prep Co-Pilot.`,
    `Enhance the executiveSummary, 4 keyTalkingPoints, and 3 likelyQuestions (with suggestedApproach) for the student's upcoming interview.`,
    `Return strict JSON with keys: "executiveSummary" (string), "keyTalkingPoints" (string[4]), "likelyQuestions" (array of { "question": string, "suggestedApproach": string }).`,
    `Ground every detail in these exact student facts:`,
    `- Student: ${sanitizeText(profile.fullName, 80)}, ${sanitizeText(profile.degreeProgram, 50)} in ${sanitizeText(profile.branchStream, 80)} at ${sanitizeText(profile.institutionName, 120)}`,
    `- Score: ${profile.scoreValue} ${profile.scoreType}, Category: ${profile.category}, Income: ${profile.annualFamilyIncomeLPA} LPA`,
    `- Scholarship: ${scholarship.name}, Round ${baseline.roundNumber}: ${baseline.roundTitle}`,
  ].join('\n');

  try {
    const response = await client.ai.models.generateContent({
      model: client.model,
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.3,
      },
    });

    const raw = response.text || '';
    const parsed = JSON.parse(raw) as {
      executiveSummary?: string;
      keyTalkingPoints?: string[];
      likelyQuestions?: Array<{ question?: string; suggestedApproach?: string }>;
    };

    if (
      parsed.executiveSummary &&
      Array.isArray(parsed.keyTalkingPoints) &&
      parsed.keyTalkingPoints.length > 0 &&
      Array.isArray(parsed.likelyQuestions) &&
      parsed.likelyQuestions.length > 0
    ) {
      return {
        ...baseline,
        generatedBy: 'gemini',
        pdfNotes: {
          ...baseline.pdfNotes,
          executiveSummary: sanitizeText(parsed.executiveSummary, 800),
          keyTalkingPoints: parsed.keyTalkingPoints
            .slice(0, 5)
            .map((t) => sanitizeText(String(t), 240)),
          likelyQuestions: parsed.likelyQuestions.slice(0, 4).map((q) => ({
            question: sanitizeText(q.question || '', 260),
            suggestedApproach: sanitizeText(q.suggestedApproach || '', 400),
          })),
        },
      };
    }
  } catch (err) {
    console.warn('[EduBridge] Gemini interview prep enhancement failed, using grounded engine:', err);
  }

  return baseline;
}
