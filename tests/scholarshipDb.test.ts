// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { Readable } from 'node:stream';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  getScholarshipById,
  insertScholarshipRecord,
  listRecordsNeedingRefresh,
  listScholarships,
  openScholarshipDb,
  recommendScholarshipsForStudent,
  refreshScholarshipVerification,
} from '../server/db/scholarshipDb';
import { createApp } from '../server/index';

function invokeExpress(
  app: ReturnType<typeof createApp>,
  method: string,
  url: string,
  body?: unknown,
  extraHeaders?: Record<string, string>
): Promise<{ status: number; json: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const raw = body !== undefined ? JSON.stringify(body) : '';
    const reqStream = Readable.from(raw ? [Buffer.from(raw)] : []);
    const req = Object.assign(reqStream, {
      method,
      url,
      headers: {
        'content-type': 'application/json',
        'content-length': String(Buffer.byteLength(raw)),
        ...Object.fromEntries(
          Object.entries(extraHeaders || {}).map(([key, value]) => [key.toLowerCase(), value])
        ),
      },
      socket: {},
      connection: {},
    }) as unknown as IncomingMessage;

    const chunks: Buffer[] = [];
    const headers: Record<string, string | string[]> = {};
    let statusCode = 200;

    const resObj = {
      statusCode: 200,
      setHeader(k: string, v: string | string[]) {
        headers[k.toLowerCase()] = v;
      },
      getHeader(k: string) {
        return headers[k.toLowerCase()];
      },
      removeHeader(k: string) {
        delete headers[k.toLowerCase()];
      },
      writeHead(code: number) {
        statusCode = code;
        return this;
      },
      write(chunk: Buffer | string) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        return true;
      },
      end(chunk?: Buffer | string) {
        if (chunk) {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        }
        const finalStatus = resObj.statusCode !== 200 ? resObj.statusCode : statusCode;
        const text = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ status: finalStatus, json: text ? JSON.parse(text) : {} });
        } catch (err) {
          reject(err);
        }
      },
      on() {
        return this;
      },
      once() {
        return this;
      },
      emit() {
        return false;
      },
    };

    app(req, resObj as unknown as ServerResponse);
  });
}

describe('EduBridge Portable SQLite Scholarship Database', () => {
  it('loads official seed records without Buddy4Study sources and excludes unverified items from confident recommendations', () => {
    const db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: true });

    const all = listScholarships(db);
    expect(all.length).toBeGreaterThanOrEqual(11);

    // Zero Buddy4Study URLs anywhere in seed sources
    for (const rec of all) {
      expect(rec.sources.length).toBeGreaterThanOrEqual(1);
      for (const src of rec.sources) {
        expect(src.sourceUrl.toLowerCase()).not.toContain('buddy4study');
        expect(src.checkedDate).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      }
    }

    // Seed includes 4 verified open NSP/AICTE/UGC schemes, 1 verified closed DST INSPIRE cycle,
    // and 6 unverified schemes whose active cycle dates could not be confirmed.
    // Unverified and closed records MUST be excluded from confident eligibility recommendations.
    const recResult = recommendScholarshipsForStudent(db, {
      educationLevel: 'Undergraduate',
      studyYear: '1st Year',
      marksPercent: 85,
      annualFamilyIncomeINR: 250000,
      gender: 'Female',
      domicileState: 'Maharashtra',
      category: 'General',
    });

    const recIds = recResult.recommendations.map((r) => r.sourceRecord.scholarship.id);
    expect(recIds).toContain('nsp-pm-usp-csscus');
    expect(recIds).toContain('aicte-pragati-degree');
    expect(recIds).not.toContain('dst-inspire-she');
    expect(recIds).not.toContain('reliance-foundation-ug');
    expect(recResult.excludedCounts.unverified).toBe(6);
    expect(recResult.excludedCounts.closed).toBe(1);
    db.close();
  });

  it('enforces schema constraints, rejects Buddy4Study as an official source, and validates ISO dates & INR bounds', () => {
    const db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: false });

    // Reject Buddy4Study as official source
    expect(() =>
      insertScholarshipRecord(db, {
        scholarship: {
          id: 'bad-b4s',
          name: 'Test Bad Source',
          provider: 'Test',
          providerType: 'foundation_trust',
          shortSummary: 'Test',
          awardAmountMinINR: 10000,
          awardAmountMaxINR: 10000,
          awardFrequency: 'annual',
          awardDetailsNote: null,
          applicationStartDate: '2026-12-01',
          applicationDeadlineDate: '2026-12-31',
          applicationUrl: 'https://example.org/apply',
          geographicScope: 'pan_india',
          scopeRegion: 'India',
          exclusivityGroup: 'independent',
          status: 'open',
          verificationNotes: null,
          nextRefreshDueDate: '2027-01-15',
        },
        rules: [],
        sources: [
          {
            id: 'src-bad',
            sourceOrganization: 'Buddy4Study',
            sourceUrl: 'https://www.buddy4study.com/scholarship/test',
            sourceType: 'provider_website',
            isOfficialSource: true,
            checkedDate: '2026-12-08',
            verificationStatus: 'verified',
          },
        ],
        requiredDocuments: [],
      })
    ).toThrow(/Buddy4Study/i);

    // Reject deadline earlier than start date
    expect(() =>
      insertScholarshipRecord(db, {
        scholarship: {
          id: 'bad-dates',
          name: 'Invalid Date Range',
          provider: 'Govt Test',
          providerType: 'central_government',
          shortSummary: 'Test',
          awardAmountMinINR: 5000,
          awardAmountMaxINR: 10000,
          awardFrequency: 'annual',
          awardDetailsNote: null,
          applicationStartDate: '2026-12-20',
          applicationDeadlineDate: '2026-12-01',
          applicationUrl: 'https://scholarships.gov.in',
          geographicScope: 'pan_india',
          scopeRegion: 'India',
          exclusivityGroup: 'central_govt',
          status: 'open',
          verificationNotes: null,
          nextRefreshDueDate: null,
        },
        rules: [],
        sources: [
          {
            id: 'src-ok',
            sourceOrganization: 'NSP',
            sourceUrl: 'https://scholarships.gov.in',
            sourceType: 'national_portal',
            isOfficialSource: true,
            checkedDate: '2026-12-08',
            verificationStatus: 'verified',
          },
        ],
        requiredDocuments: [],
      })
    ).toThrow(/applicationDeadlineDate/i);

    db.close();
  });

  it('inserts verified scholarships, queries by student criteria without inferring missing fields, and preserves qualitative review notes', () => {
    const db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: false });

    insertScholarshipRecord(db, {
      scholarship: {
        id: 'verified-pragati-test',
        name: 'AICTE Pragati Scholarship (Verified Cycle)',
        provider: 'All India Council for Technical Education (AICTE)',
        providerType: 'statutory_body',
        shortSummary: 'Technical degree scholarship for female students.',
        awardAmountMinINR: 50000,
        awardAmountMaxINR: 50000,
        awardFrequency: 'annual',
        awardDetailsNote: 'INR 50,000/year up to 4 years',
        applicationStartDate: '2026-10-01',
        applicationDeadlineDate: '2026-12-31',
        applicationUrl: 'https://scholarships.gov.in',
        geographicScope: 'pan_india',
        scopeRegion: 'India',
        exclusivityGroup: 'central_govt',
        status: 'open',
        verificationNotes: 'Verified live cycle dates on scholarships.gov.in',
        nextRefreshDueDate: '2027-01-05',
      },
      rules: [
        {
          id: 'rule-edu',
          ruleGroup: 'default',
          ruleType: 'education_level',
          operator: 'eq',
          valueText: 'Undergraduate',
          isMandatory: true,
          requiresHumanReview: false,
          notes: 'Technical degree level',
        },
        {
          id: 'rule-gen',
          ruleGroup: 'default',
          ruleType: 'gender',
          operator: 'eq',
          valueText: 'Female',
          isMandatory: true,
          requiresHumanReview: false,
        },
        {
          id: 'rule-inc',
          ruleGroup: 'default',
          ruleType: 'max_family_income_inr',
          operator: 'lte',
          valueNumeric: 800000,
          valueText: '800000',
          isMandatory: true,
          requiresHumanReview: false,
        },
        {
          id: 'rule-qual',
          ruleGroup: 'default',
          ruleType: 'qualitative_review',
          operator: 'manual_review',
          otherConditionKey: 'max_two_girls_per_family',
          valueText: 'Maximum two girl children per family; AICTE-approved college required.',
          isMandatory: true,
          requiresHumanReview: true,
          notes: 'Verify AICTE institution approval and family limit manually.',
        },
      ],
      sources: [
        {
          id: 'src-aicte',
          sourceOrganization: 'AICTE / NSP',
          sourceUrl: 'https://www.aicte.gov.in/',
          sourceType: 'govt_department',
          isOfficialSource: true,
          checkedDate: '2026-12-08',
          verificationStatus: 'verified',
        },
      ],
      requiredDocuments: [
        {
          id: 'doc-inc',
          documentName: 'State/UT Income Certificate',
          documentCategory: 'income',
          isMandatory: true,
          notes: 'Annual income <= INR 8 Lakh',
        },
      ],
    });

    // 1. Matching female UG student within income limit
    const matchRes = recommendScholarshipsForStudent(db, {
      educationLevel: 'Undergraduate',
      gender: 'Female',
      annualFamilyIncomeINR: 420000,
    });

    expect(matchRes.recommendations).toHaveLength(1);
    const rec = matchRes.recommendations[0];
    expect(rec.derivedAssessment.matchStatus).toBe('eligible_with_manual_checks');
    expect(rec.derivedAssessment.humanReviewNotes).toContain(
      'Verify AICTE institution approval and family limit manually.'
    );
    expect(rec.derivedAssessment.officialSources[0].url).toBe('https://www.aicte.gov.in/');
    expect(rec.sourceRecord.requiredDocuments[0].documentName).toBe('State/UT Income Certificate');
    // Source row remains untouched (no derived score properties mixed into source facts)
    expect('fitScore' in rec.sourceRecord.scholarship).toBe(false);

    // 2. Missing income input must NOT be inferred as passing
    const missingInputRes = recommendScholarshipsForStudent(db, {
      educationLevel: 'Undergraduate',
      gender: 'Female',
    });
    expect(missingInputRes.recommendations).toHaveLength(0);
    expect(missingInputRes.ineligibleOrIncomplete[0].derivedAssessment.matchStatus).toBe(
      'missing_student_input'
    );

    // 3. Male student is ineligible
    const ineligibleRes = recommendScholarshipsForStudent(db, {
      educationLevel: 'Undergraduate',
      gender: 'Male',
      annualFamilyIncomeINR: 300000,
    });
    expect(ineligibleRes.recommendations).toHaveLength(0);
    expect(ineligibleRes.ineligibleOrIncomplete[0].derivedAssessment.matchStatus).toBe(
      'ineligible'
    );

    db.close();
  });

  it('supports refreshing unverified deadlines via API and unlocking confident recommendations', async () => {
    const db = openScholarshipDb({ dbPath: ':memory:', seedIfEmpty: true });
    const app = createApp({ db, catalogAdminKey: 'test-catalog-key' });

    // Confirm Reliance UG starts as unverified and needs refresh
    const staleList = listRecordsNeedingRefresh(db, '2026-12-08');
    expect(staleList.some((r) => r.scholarship.id === 'reliance-foundation-ug')).toBe(true);

    // Refresh via Express PATCH endpoint after checking official Reliance portal
    const refreshRes = await invokeExpress(
      app,
      'PATCH',
      '/api/db/scholarships/reliance-foundation-ug/refresh',
      {
        status: 'open',
        applicationStartDate: '2026-12-01',
        applicationDeadlineDate: '2027-01-25',
        nextRefreshDueDate: '2027-02-01',
        verificationNotes: 'Verified live 2026-27 cycle deadline on scholarships.reliancefoundation.org.',
        checkedDate: '2026-12-08',
      },
      { 'X-Catalog-Admin-Key': 'test-catalog-key' }
    );
    expect(refreshRes.status).toBe(200);

    const updated = getScholarshipById(db, 'reliance-foundation-ug');
    expect(updated?.scholarship.status).toBe('open');
    expect(updated?.scholarship.applicationDeadlineDate).toBe('2027-01-25');

    // Now query /api/db/recommend for an eligible 1st-year UG student
    const recApi = await invokeExpress(app, 'POST', '/api/db/recommend', {
      criteria: {
        educationLevel: 'Undergraduate',
        studyYear: '1st Year',
        marksPercent: 82,
        annualFamilyIncomeINR: 350000,
      },
    });
    expect(recApi.status).toBe(200);
    const recs = recApi.json.recommendations as Array<{
      sourceRecord: { scholarship: { id: string } };
    }>;
    expect(recs.some((r) => r.sourceRecord.scholarship.id === 'reliance-foundation-ug')).toBe(true);

    // Also test direct refresh helper status -> closed removes it from recommendations
    refreshScholarshipVerification(db, 'reliance-foundation-ug', {
      status: 'closed',
      checkedDate: '2027-02-01',
    });
    const afterClose = recommendScholarshipsForStudent(db, {
      educationLevel: 'Undergraduate',
      studyYear: '1st Year',
      marksPercent: 82,
      annualFamilyIncomeINR: 350000,
    });
    expect(
      afterClose.recommendations.some(
        (r) => r.sourceRecord.scholarship.id === 'reliance-foundation-ug'
      )
    ).toBe(false);
    expect(afterClose.excludedCounts.closed).toBe(2);

    db.close();
  });
});
