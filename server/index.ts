import express from 'express';
import crypto from 'node:crypto';
import path from 'node:path';
import fs from 'node:fs';
import type { DatabaseSync } from 'node:sqlite';
import { analyzeScholarshipGaps } from '../src/core/gapEngine';
import { prepareAndValidateForPortal } from '../src/core/executionAgent';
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
import {
  deleteSessionToken,
  getStudentBySessionToken,
  listStudentApplications,
  loginDemoStudentAccount,
  loginStudentAccount,
  registerStudentAccount,
  updateStudentApplicationRecord,
  updateStudentProfileData,
  upsertStudentApplications,
} from './db/studentAuthDb';
import {
  ensurePostgresStudentSchema,
  pgDeleteSessionToken,
  pgGetStudentBySessionToken,
  pgListStudentApplications,
  pgLoginDemoStudentAccount,
  pgLoginStudentAccount,
  pgRegisterStudentAccount,
  pgUpdateStudentApplicationRecord,
  pgUpdateStudentProfileData,
  pgUpsertStudentApplications,
} from './db/postgresStudentDb';
import type {
  CollectedGapData,
  DashboardApplicationStatus,
  RenewalRecord,
  StudentApplicationRecord,
  StudentProfile,
} from '../src/types/edubridge';
import type { DbScholarshipStatus, StudentQueryCriteria } from '../src/types/scholarshipDb';

export function createApp(options?: { db?: DatabaseSync; catalogAdminKey?: string }) {
  const app = express();
  app.disable('x-powered-by');
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (req.path.startsWith('/api/')) res.setHeader('Cache-Control', 'no-store');
    next();
  });
  app.use(express.json({ limit: '1mb' }));

  const requestBuckets = new Map<string, { count: number; resetAt: number }>();
  let requestCount = 0;
  const rateLimit = (maxRequests: number, windowMs: number): express.RequestHandler =>
    (req, res, next) => {
      const now = Date.now();
      requestCount += 1;
      if (requestCount % 500 === 0) {
        for (const [key, bucket] of requestBuckets) {
          if (bucket.resetAt <= now) requestBuckets.delete(key);
        }
      }
      const key = `${maxRequests}:${windowMs}:${req.ip || req.socket.remoteAddress || 'unknown'}`;
      let bucket = requestBuckets.get(key);
      if (!bucket || bucket.resetAt <= now) {
        bucket = { count: 0, resetAt: now + windowMs };
        requestBuckets.set(key, bucket);
      }
      bucket.count += 1;
      if (bucket.count > maxRequests) {
        res.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
        res.status(429).json({ error: 'Too many requests. Please try again shortly.' });
        return;
      }
      next();
    };

  app.use(['/api/ai/draft-sop', '/api/ai/interview-prep'], rateLimit(20, 60 * 1000));

  let dbInstance: DatabaseSync | null = options?.db ?? null;
  const getDb = (): DatabaseSync => {
    if (!dbInstance) {
      dbInstance = process.env.VERCEL
        ? openScholarshipDb({ dbPath: ':memory:' })
        : openScholarshipDb();
    }
    return dbInstance;
  };
  const usePostgresForStudents = Boolean(process.env.VERCEL && process.env.DATABASE_URL);

  const requireCatalogAdmin: express.RequestHandler = (req, res, next) => {
    if (process.env.VERCEL) {
      res.status(503).json({ error: 'The Vercel scholarship catalog is read-only. Update the source catalog and redeploy to publish changes.' });
      return;
    }
    const configuredKey = (options?.catalogAdminKey ?? process.env.CATALOG_ADMIN_KEY)?.trim();
    if (!configuredKey) {
      res.status(503).json({ error: 'Catalog editing is disabled until CATALOG_ADMIN_KEY is configured.' });
      return;
    }
    const suppliedKey = req.header('x-catalog-admin-key') || '';
    const configured = Buffer.from(configuredKey);
    const supplied = Buffer.from(suppliedKey);
    if (configured.length !== supplied.length || !crypto.timingSafeEqual(configured, supplied)) {
      res.status(401).json({ error: 'Valid catalog administrator key is required.' });
      return;
    }
    next();
  };

  const requirePersistentStudentStore: express.RequestHandler = (_req, res, next) => {
    if (process.env.VERCEL && !process.env.DATABASE_URL) {
      res.status(503).json({ error: 'Student accounts are unavailable until a PostgreSQL database is connected in Vercel.' });
      return;
    }
    next();
  };
  app.use('/api/auth', requirePersistentStudentStore);
  app.use('/api/student', requirePersistentStudentStore);

  app.get('/api/health', async (_req, res) => {
    if (usePostgresForStudents) {
      try { await ensurePostgresStudentSchema(); }
      catch { res.status(503).json({ status: 'unavailable', error: 'Student database is unavailable.' }); return; }
    }
    const db = getDb();
    const countRow = db.prepare('SELECT COUNT(*) AS cnt FROM scholarships').get() as { cnt: number };
    res.json({
      status: 'ok',
      service: 'EduBridge Scholarship Preparation & Guidance Assistant',
      geminiConfigured: isGeminiConfigured(),
      catalogCount: countRow.cnt,
      studentPersistenceConfigured: !process.env.VERCEL || Boolean(process.env.DATABASE_URL),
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

  app.post('/api/db/scholarships', requireCatalogAdmin, (req, res) => {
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

  app.patch('/api/db/scholarships/:id/refresh', requireCatalogAdmin, (req, res) => {
    const db = getDb();
    const patch = req.body as RefreshScholarshipInput | undefined;
    if (!patch || !patch.status) {
      res.status(400).json({ error: 'status is required to refresh scholarship verification.' });
      return;
    }
    try {
      const updated = refreshScholarshipVerification(db, String(req.params.id), patch);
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

  // =========================================================================
  // Student Auth, Sessions & Persistent Applications (SQLite-Backed)
  // =========================================================================
  const extractBearer = (authHeader?: string): string => {
    if (!authHeader || !authHeader.startsWith('Bearer ')) return '';
    return authHeader.slice(7).trim();
  };

  app.post('/api/auth/register', rateLimit(20, 15 * 60 * 1000), async (req, res) => {
    const db = getDb();
    const { email, password, profile, gapData } = (req.body || {}) as {
      email?: string;
      password?: string;
      profile?: StudentProfile;
      gapData?: CollectedGapData;
    };
    if (!email || !password || !profile) {
      res.status(400).json({ error: 'email, password, and student profile are required.' });
      return;
    }
    try {
      const session = usePostgresForStudents
        ? await pgRegisterStudentAccount({ email, password, profile, gapData })
        : registerStudentAccount(db, { email, password, profile, gapData });
      res.status(201).json({
        ...session,
        applications: usePostgresForStudents ? await pgListStudentApplications(session.student.id) : listStudentApplications(db, session.student.id),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Unable to register student account.',
      });
    }
  });

  app.post('/api/auth/login', rateLimit(20, 15 * 60 * 1000), async (req, res) => {
    const db = getDb();
    const { email, password } = (req.body || {}) as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    try {
      const session = usePostgresForStudents ? await pgLoginStudentAccount(email, password) : loginStudentAccount(db, email, password);
      res.json({
        ...session,
        applications: usePostgresForStudents ? await pgListStudentApplications(session.student.id) : listStudentApplications(db, session.student.id),
      });
    } catch (err) {
      res.status(401).json({
        error: err instanceof Error ? err.message : 'Invalid email or password.',
      });
    }
  });

  app.post('/api/auth/demo-login', rateLimit(20, 15 * 60 * 1000), async (req, res) => {
    const db = getDb();
    const presetId = typeof req.body?.presetId === 'string' ? req.body.presetId : undefined;
    try {
      const session = usePostgresForStudents ? await pgLoginDemoStudentAccount(presetId) : loginDemoStudentAccount(db, presetId);
      res.json({
        ...session,
        applications: usePostgresForStudents ? await pgListStudentApplications(session.student.id) : listStudentApplications(db, session.student.id),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Demo login failed.',
      });
    }
  });

  app.post('/api/auth/logout', async (req, res) => {
    const token = extractBearer(req.headers.authorization);
    if (token) {
      if (usePostgresForStudents) await pgDeleteSessionToken(token);
      else deleteSessionToken(getDb(), token);
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/me', async (req, res) => {
    const db = getDb();
    const token = extractBearer(req.headers.authorization);
    const student = usePostgresForStudents ? await pgGetStudentBySessionToken(token) : getStudentBySessionToken(db, token);
    if (!student) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({
      student,
      applications: usePostgresForStudents ? await pgListStudentApplications(student.id) : listStudentApplications(db, student.id),
    });
  });

  app.put('/api/student/profile', async (req, res) => {
    const db = getDb();
    const token = extractBearer(req.headers.authorization);
    const student = usePostgresForStudents ? await pgGetStudentBySessionToken(token) : getStudentBySessionToken(db, token);
    if (!student) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const { profile, gapData } = (req.body || {}) as {
      profile?: StudentProfile;
      gapData?: CollectedGapData;
    };
    if (!profile) {
      res.status(400).json({ error: 'profile is required.' });
      return;
    }
    const updated = usePostgresForStudents ? await pgUpdateStudentProfileData(student.id, profile, gapData) : updateStudentProfileData(db, student.id, profile, gapData);
    res.json({ student: updated });
  });

  app.get('/api/student/applications', async (req, res) => {
    const db = getDb();
    const token = extractBearer(req.headers.authorization);
    const student = usePostgresForStudents ? await pgGetStudentBySessionToken(token) : getStudentBySessionToken(db, token);
    if (!student) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    res.json({ applications: usePostgresForStudents ? await pgListStudentApplications(student.id) : listStudentApplications(db, student.id) });
  });

  app.post('/api/student/applications', async (req, res) => {
    const db = getDb();
    const token = extractBearer(req.headers.authorization);
    const student = usePostgresForStudents ? await pgGetStudentBySessionToken(token) : getStudentBySessionToken(db, token);
    if (!student) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    const apps = req.body?.applications as Array<{
      scholarshipId: string;
      scholarshipName: string;
      provider: string;
      awardAmountINR: number;
      awardLabel: string;
      trackingId?: string;
      status?: DashboardApplicationStatus;
      pipelineStage?: StudentApplicationRecord['pipelineStage'];
      activeRoundNumber?: number;
      interviewWindowLabel?: string;
      nextRenewalDate?: string | null;
      mappedPayload: Record<string, string>;
      attachedDocs: Array<{ label: string; fileName: string; source: string }>;
      agentLogs: Array<{ timestamp: string; title: string; detail: string }>;
      renewal?: RenewalRecord | null;
      submittedAt?: string;
    }>;
    if (!Array.isArray(apps) || apps.length === 0) {
      res.status(400).json({ error: 'applications array is required.' });
      return;
    }
    try {
      const saved = usePostgresForStudents ? await pgUpsertStudentApplications(student.id, apps) : upsertStudentApplications(db, student.id, apps);
      res.status(201).json({ applications: saved });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Invalid application payload.',
      });
    }
  });

  app.patch('/api/student/applications/:id', async (req, res) => {
    const db = getDb();
    const token = extractBearer(req.headers.authorization);
    const student = usePostgresForStudents ? await pgGetStudentBySessionToken(token) : getStudentBySessionToken(db, token);
    if (!student) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }
    try {
      const updated = usePostgresForStudents ? await pgUpdateStudentApplicationRecord(student.id, req.params.id, req.body || {}) : updateStudentApplicationRecord(db, student.id, req.params.id, req.body || {});
      res.json({ application: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Application not found.';
      const status = msg.includes('not found') ? 404 : 400;
      res.status(status).json({ error: msg });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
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
  /server\/(index|start)\.ts$/.test(process.argv[1].replace(/\\/g, '/'));

if (isMainModule) {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('[EduBridge] PORT must be an integer between 1 and 65535.');
    process.exit(1);
  }
  const host = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
  const app = createApp();

  const start = async () => {
    let viteServer: { close: () => Promise<void> } | null = null;
    if (process.env.NODE_ENV !== 'production') {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa',
      });
      viteServer = vite;
      app.use(vite.middlewares);
    }

    const httpServer = app.listen(port, host, () => {
      console.log(
        `[EduBridge] Listening on http://${host}:${port} (Gemini configured: ${isGeminiConfigured()})`
      );
    });

    httpServer.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE') {
        console.error(
          `\n[EduBridge] Port ${port} is already in use by another running server.\n` +
            `• Option 1: Open http://localhost:${port} if EduBridge is already running.\n` +
            `• Option 2 (Windows PowerShell): Identify the listener first:\n` +
            `    Get-NetTCPConnection -LocalPort ${port} -State Listen | ForEach-Object { Get-Process -Id $_.OwningProcess }\n` +
            `    Stop only the process you have confirmed belongs to EduBridge.\n` +
            `• Option 3: Run on a different port temporarily:\n` +
            `    $env:PORT=3001; npm run dev   (PowerShell)\n` +
            `    PORT=3001 npm run dev         (macOS / Linux)\n`
        );
        Promise.resolve(viteServer?.close()).finally(() => process.exit(1));
        return;
      }
      throw err;
    });

    const shutdown = () => {
      httpServer.close(() => {
        if (viteServer) {
          void viteServer.close().finally(() => process.exit(0));
        } else {
          process.exit(0);
        }
      });
    };
    process.once('SIGINT', shutdown);
    process.once('SIGTERM', shutdown);
  };

  start();
}
