# EduBridge

**Scholarship Preparation & Guidance Assistant** for PromptWars Challenge 1: *Build an AI Agent That Gets Things Done*.

EduBridge helps students create a reusable profile, find scholarships that may fit, prepare application materials for official portals, practice for interview-based scholarships, and organize renewal requirements.

## What the demo does

1. **Student profile:** collect academic, preference, eligibility, and document checklist details once.
2. **Scholarship recommendations:** evaluate structured eligibility rules from the SQLite catalog and explain matched, unmet, and manual-review criteria.
3. **Application preparation:** reuse profile data, identify missing requirements, normalize common formats, and prepare an editable pack with official links.
4. **Interview preparation:** offer grounded practice materials only for scholarships configured with an interview stage.
5. **Renewal guidance:** help students review renewal criteria and maintain a checklist based on their own updates.

EduBridge **does not submit applications to scholarship providers** and does not receive live application, interview, or award status updates. “Opened official application page” means the student opened a provider link. Dashboard statuses marked “Self-Reported” are entered by the student and are not verified by EduBridge. Students must review and submit applications on the official provider site.

## Technology

- React 19, TypeScript, Vite, Tailwind CSS v4
- Node.js 22.13+ and Express
- SQLite catalog and student account storage using Node's built-in `node:sqlite`
- Optional server-side Google Gemini API for SOP and interview-prep drafts, with deterministic grounded fallback when no key is configured
- Pure TypeScript matching, gap analysis, application preparation, interview prep, renewal, sanitization, and PDF generation modules

## Requirements and setup

Use Node.js **22.13 or later** (the server uses the built-in SQLite module).

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The `dev` command starts Express and serves the Vite app from the same local server. The optional `dev:server` and `dev:web` scripts are for running the API and Vite separately.

For Gemini drafts, add `GEMINI_API_KEY` to `.env`. The key is read on the server and must never be added to frontend code or committed.

The SQLite database is created at `data/edubridge.db` on first run. The `data/` folder is ignored by Git; the schema and seed catalog are in `db/`.

## Catalog editing

The official-source catalog is read-only unless a catalog admin key is configured. To enable the **Verify / Refresh** action, set a private, random `CATALOG_ADMIN_KEY` in `.env`; the catalog editor asks for it when saving a verification update. The key is sent only with that request and is not saved in browser storage. Do not use a shared or guessable key on a network-accessible deployment.

Scholarship records should be based on official government or provider sources. See [the data-entry and verification guide](docs/DATA_ENTRY_GUIDE.md). EduBridge does not use Buddy4Study as a data source.

## Production build

```powershell
npm run typecheck
npm test
npm run build
npm start
```

`npm start` serves the production build and binds to `0.0.0.0` by default. Set `PORT` and `HOST` through the environment when deploying. Development binds to `127.0.0.1` by default; use `HOST=0.0.0.0` only when you intend to expose the development server to another device or network.

## Demo and data safety

- Use the demo profiles for judging. They contain sample data.
- Do not enter real Aadhaar numbers, bank account details, or sensitive documents in a public hackathon demo. Student data is stored in the local SQLite database; this project is a prototype and has not been assessed for production privacy or security compliance.
- Recommendations are based on the rules and source-check dates stored in the local catalog. They are guidance, not an award guarantee. Students should verify current eligibility and deadlines with the official provider.
- The activity log records EduBridge actions; it is not proof of an event on an external scholarship portal.

## Verification

```powershell
npm run typecheck
npm test
npm run build
```
