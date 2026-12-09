import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { analyzeScholarshipGaps } from '../src/core/gapEngine';
import {
  prepareAndValidateForPortal,
  submitApprovedPortalApplication,
} from '../src/core/executionAgent';
import {
  dbRecommendationsToBatchResult,
  dbRecordToScholarship,
  studentProfileToQueryCriteria,
} from '../src/core/dbCatalogAdapter';
import {
  draftSopWithGemini,
  generateInterviewPrepWithGemini,
  isGeminiConfigured,
} from './geminiService';
import {
  getScholarshipById,
  insertScholarshipRecord,
  listRecordsNeedingRefresh,
  listScholarships,
  openScholarshipDb,
  recommendScholarshipsForStudent,
  refreshScholarshipVerification,
  type InsertScholarshipInput,
  type RefreshScholarshipInput,
} from './db/scholarshipDb';
import type {
  CollectedGapData,
  PreparedApplication,
  StudentProfile,
} from '../src/types/edubridge';
import type { DbScholarshipStatus, StudentQueryCriteria } from '../src/types/scholarshipDb';

export function createApp(options?: { db?: DatabaseSync }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  let dbInstance: DatabaseSync | null = options?.db ?? null;
  const getDb = (): DatabaseSync => {
    if (!dbInstance) {
      dbInstance = openScholarshipDb();
    }
    return dbInstance;
  };

  app.get('/api/health', (_req, res) => {
    const db = getDb();
    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM scholarships').get() as { cnt: number };
    res.json({
      status: 'ok',
      service: 'EduBridge Autonomous Scholarship Agent',
      geminiConfigured: isGeminiConfigured(),
      catalogCount: countRow.cnt,
    });
  });

  app.get('/api/scholarships', (_req, res) => {
    const db = getDb();
    const records = listScholarships(db);
    res.json({ scholarships: records.map(dbRecordToScholarship) });
  });

  // =========================================================================
  // Official SQLite Scholarship Catalog, Matching & Refresh Endpoints
  // =========================================================================
  app.get('/api/db/scholarships', (req, res) => {
    const db = getDb();
    const statusParam = req.query.status as DbScholarshipStatus | undefined;
    const validStatuses: DbScholarshipStatus[] = ['open', 'upcoming', 'closed', 'unverified'];
    if (statusParam && !validStatuses.includes(statusParam)) {
      res.status(400).json({ error: 'Invalid status filter.' });
      return;
    }
    if (req.query.needsRefresh === 'true') {
      const records = listRecordsNeedingRefresh(db);
      res.json({ records });
      return;
    }
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const records = listScholarships(db, { status: statusParam, search });
    res.json({ records });
  });

  app.post('/api/db/scholarships', (req, res) => {
    const db = getDb();
    const payload = req.body as InsertScholarshipInput | undefined;
    if (!payload || !payload.scholarship || !Array.isArray(payload.sources)) {
      res.status(400).json({ error: 'scholarship, rules, sources, and requiredDocuments are required.' });
      return;
    }
    try {
      const created = insertScholarshipRecord(db, {
        scholarship: payload.scholarship,
        rules: Array.isArray(payload.rules) ? payload.rules : [],
        sources: payload.sources,
        requiredDocuments: Array.isArray(payload.requiredDocuments)
          ? payload.requiredDocuments
          : [],
      });
      res.status(201).json({ record: created });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to insert scholarship record.',
      });
    }
  });

  app.post('/api/db/recommend', (req, res) => {
    const db = getDb();
    const criteria = (req.body?.criteria || {}) as StudentQueryCriteria;
    const includeUpcoming = Boolean(req.body?.includeUpcoming);
    const result = recommendScholarshipsForStudent(db, criteria, { includeUpcoming });
    res.json(result);
  });

  app.patch('/api/db/scholarships/:id/refresh', (req, res) => {
    const db = getDb();
    const patch = req.body as RefreshScholarshipInput | undefined;
    if (!patch || !patch.status) {
      res.status(400).json({ error: 'status is required to refresh scholarship verification.' });
      return;
    }
    try {
      const updated = refreshScholarshipVerification(db, req.params.id, patch);
      res.json({ record: updated });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Failed to refresh scholarship verification.',
      });
    }
  });

  app.post('/api/agent/match', (req, res) => {
    const profile = req.body?.profile as StudentProfile | undefined;
    if (!profile || !profile.fullName) {
      res.status(400).json({ error: 'Valid student profile is required.' });
      return;
    }
    const db = getDb();
    const criteria = studentProfileToQueryCriteria(profile);
    const dbResponse = recommendScholarshipsForStudent(db, criteria);
    const result = dbRecommendationsToBatchResult(profile, dbResponse);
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
    const db = getDb();
    const selected = selectedIds
      .map((id) => getScholarshipById(db, id))
      .filter((r): r is NonNullable<typeof r> => r !== null)
      .map(dbRecordToScholarship);
    const analysis = analyzeScholarshipGaps(profile, selected, gapData);
    res.json(analysis);
  });

  app.post('/api/ai/draft-sop', async (req, res) => {
    const profile = req.body?.profile as StudentProfile | undefined;
    const scholarshipId = req.body?.scholarshipId as string | undefined;
    const requirementId = req.body?.requirementId as string | undefined;

    const db = getDb();
    const record = scholarshipId ? getScholarshipById(db, scholarshipId) : null;
    const scholarship = record ? dbRecordToScholarship(record) : undefined;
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
    const db = getDb();
    const record = scholarshipId ? getScholarshipById(db, scholarshipId) : null;
    const scholarship = record ? dbRecordToScholarship(record) : undefined;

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

    const db = getDb();
    const record = scholarshipId ? getScholarshipById(db, scholarshipId) : null;
    const scholarship = record ? dbRecordToScholarship(record) : undefined;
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

  // Serve production build only in production mode
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  return app;
}

// Start HTTP server only when executed directly (not when imported in tests)
const isMainModule =
  typeof process !== 'undefined' &&
  process.argv[1] &&
  process.argv[1].replace(/\\/g, '/').endsWith('server/index.ts');

if (isMainModule) {
  const port = Number(process.env.PORT || 3000);
  const app = createApp();

  const start = async () => {
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    }

    app.listen(port, '0.0.0.0', () => {
      console.log(
        `[EduBridge API] Listening on http://0.0.0.0:${port} (Gemini configured: ${isGeminiConfigured()})`
      );
    });
  };

  start();
}
