# EduBridge — Autonomous AI Scholarship Lifecycle Agent

Built for **PromptWars — Challenge 1: Autonomous Systems** (*"Build an AI Agent That Gets Things Done"*).

EduBridge goes beyond passive scholarship aggregators (like Buddy4Study) by acting as a stateful, multi-step autonomous execution agent across the entire student scholarship lifecycle:

1. **Stage 1 — Single-Profile Student Onboarding:** Capture personal, academic, socio-economic, preference, and 5 core verification documents once (supports real uploads or 1-click sample files + 2 quick-fill student presets).
2. **Stage 2 — Autonomous Scholarship Matching & Batch Selection:** Evaluates eligibility, computes fit & selection probabilities, enforces central/state exclusivity constraints, and selects an optimal portfolio with transparent rationale (editable by the student, with live agent adaptation).
3. **Stage 3 — Smart Gap & Deduplicated Collector:** Reuses Stage 1 profile & documents automatically across all selected scholarships, deduplicates shared DBT banking/fee/institution fields, and drafts grounded SOP answers via **Google Gemini API** (or deterministic grounded fallback when offline).
4. **Stage 4 — Autonomous Multi-Application Execution (With Approval Gate):** Maps fields into an embedded **Sandboxed Scholarship Application Portal**, catches and recovers simulated validation errors (e.g., CGPA → Percentage conversion, IFSC uppercase normalization), logs every step in the live **Agent Activity & Decision Log**, and pauses at an explicit **Review & Approve** gate before final submission.
5. **Stage 5 — Multi-Round Interview Alerts & Prep Co-Pilot:** Tracks application stages, triggers interview alerts, and provides an **Interactive Narrated Video Guide**, downloadable **PDF Notes (`.pdf`)**, and grounded **Clarity MCQs**.
6. **Stage 6 — Proactive Next-Year Renewal Tracker:** Monitors award renewal windows, re-validates updated CGPA/backlogs/income constraints, and includes a **"Simulate Next Academic Year"** timeline control.

---

## Tech Stack & Architecture
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend API:** Node.js + Express (`server/index.ts`) + `@google/genai` (`server/geminiService.ts`)
- **Shared Core Engines (`src/core/`):** Pure TypeScript modules for matching, gap analysis, sandboxed portal validation & recovery, interview prep, renewal tracking, sanitization, and pure-TS PDF 1.4 generation.
- **Testing:** Vitest + React Testing Library (`tests/edubridgeCore.test.ts`, `tests/appWorkflow.test.tsx`)

---

## Quick Start

```bash
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY from Google AI Studio
npm run dev            # Runs Express API (:3001) + Vite Web App (:5173)
```

### Verification Commands
```bash
npm run typecheck
npm test
npm run build
```

> **Security Note:** Never commit `.env` or API keys. `GEMINI_API_KEY` is read strictly on the server via `process.env.GEMINI_API_KEY`. When omitted, EduBridge seamlessly uses its deterministic grounded AI engine so demos and automated tests run reliably offline.
