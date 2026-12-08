import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { SCHOLARSHIP_CATALOG } from '../src/data/scholarships';
import { runAutonomousBatchSelection } from '../src/core/matchingEngine';
import { analyzeScholarshipGaps } from '../src/core/gapEngine';
import {
  prepareAndValidateForPortal,
  submitApprovedPortalApplication,
} from '../src/core/executionAgent';
import {
  draftSopWithGemini,
  generateInterviewPrepWithGemini,
  isGeminiConfigured,
} from './geminiService';
import type {
  CollectedGapData,
  PreparedApplication,
  StudentProfile,
} from '../src/types/edubridge';

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'EduBridge Autonomous Scholarship Agent',
      geminiConfigured: isGeminiConfigured(),
      catalogCount: SCHOLARSHIP_CATALOG.length,
    });
  });

  app.get('/api/scholarships', (_req, res) => {
    res.json({ scholarships: SCHOLARSHIP_CATALOG });
  });

  app.post('/api/agent/match', (req, res) => {
    const profile = req.body?.profile as StudentProfile | undefined;
    if (!profile || !profile.fullName) {
      res.status(400).json({ error: 'Valid student profile is required.' });
      return;
    }
    const result = runAutonomousBatchSelection(profile, SCHOLARSHIP_CATALOG);
    res.json(result);
  });

  app.post('/api/agent/gaps', (req, res) => {
    const profile = req.body?.profile as StudentProfile | undefined;
    const selectedIds = (req.body?.selectedIds as string[]) || [];
    const gapData = req.body?.gapData as CollectedGapData | undefined;
    if (!profile || !gapData) {
      res.status(400).json({ error: 'profile and gapData are required.' });
      return;
    }
    const selected = SCHOLARSHIP_CATALOG.filter((s) => selectedIds.includes(s.id));
    const analysis = analyzeScholarshipGaps(profile, selected, gapData);
    res.json(analysis);
  });

  app.post('/api/ai/draft-sop', async (req, res) => {
    const profile = req.body?.profile as StudentProfile | undefined;
    const scholarshipId = req.body?.scholarshipId as string | undefined;
    const requirementId = req.body?.requirementId as string | undefined;

    const scholarship = SCHOLARSHIP_CATALOG.find((s) => s.id === scholarshipId);
    const requirement = scholarship?.gapRequirements.find((r) => r.id === requirementId);

    if (!profile || !scholarship || !requirement) {
      res.status(400).json({ error: 'profile, scholarshipId, and requirementId are required.' });
      return;
    }

    const drafted = await draftSopWithGemini(profile, scholarship, requirement);
    res.json(drafted);
  });

  app.post('/api/portal/prepare', (req, res) => {
    const profile = req.body?.profile as StudentProfile | undefined;
    const scholarshipId = req.body?.scholarshipId as string | undefined;
    const gapData = req.body?.gapData as CollectedGapData | undefined;
    const scholarship = SCHOLARSHIP_CATALOG.find((s) => s.id === scholarshipId);

    if (!profile || !scholarship || !gapData) {
      res.status(400).json({ error: 'profile, scholarshipId, and gapData are required.' });
      return;
    }

    const prepared = prepareAndValidateForPortal(profile, scholarship, gapData);
    res.json({ prepared });
  });

  app.post('/api/portal/submit', (req, res) => {
    const prepared = req.body?.prepared as PreparedApplication | undefined;
    if (!prepared) {
      res.status(400).json({ error: 'prepared application payload is required.' });
      return;
    }
    try {
      const submitted = submitApprovedPortalApplication(prepared);
      res.json({ submitted });
    } catch (err) {
      res.status(422).json({
        error: err instanceof Error ? err.message : 'Approval gate rejected submission.',
      });
    }
  });

  app.post('/api/ai/interview-prep', async (req, res) => {
    const profile = req.body?.profile as StudentProfile | undefined;
    const scholarshipId = req.body?.scholarshipId as string | undefined;
    const gapData = req.body?.gapData as CollectedGapData | undefined;
    const roundNumber = Number(req.body?.roundNumber || 1);

    const scholarship = SCHOLARSHIP_CATALOG.find((s) => s.id === scholarshipId);
    if (!profile || !scholarship || !gapData) {
      res.status(400).json({ error: 'profile, scholarshipId, and gapData are required.' });
      return;
    }

    const pkg = await generateInterviewPrepWithGemini(
      profile,
      scholarship,
      gapData,
      roundNumber
    );
    res.json({ prepPackage: pkg });
  });

  // Serve production build if present
  const distPath = path.resolve(process.cwd(), 'dist');
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  return app;
}

// Start HTTP server only when executed directly (not when imported in tests)
const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('server/index.ts');

if (isMainModule) {
  const port = Number(process.env.PORT || 3001);
  const app = createApp();
  app.listen(port, () => {
    console.log(
      `[EduBridge API] Listening on http://localhost:${port} (Gemini configured: ${isGeminiConfigured()})`
    );
  });
}
