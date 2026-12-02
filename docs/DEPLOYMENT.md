# NEXT NEWS BD — Architecture, API, Admin Setup & Deployment Guide

## 1. Environment Variables
See `.env.example`:
- `GEMINI_API_KEY`: Server-side API key for `@google/genai` (`gemini-4-hydrogen` + Google Search grounding).
- `APP_URL`: Canonical deployment URL used for `/sitemap.xml` and `/robots.txt`.
- `ADMIN_PASSCODE` / `ADMIN_EMAIL` (optional): Pre-configured Super Admin login override. When omitted, the first visitor to `/admin/login` claims the Super Admin account via a one-time bootstrap form.

## 2. Admin Setup & Role-Based Access Control
1. Navigate to `/admin/login`.
2. Claim the initial Super Admin account (or sign in using `ADMIN_EMAIL` / `ADMIN_PASSCODE`).
3. Create additional staff accounts under **Staff & RBAC Logs** across 8 roles: `Super Admin`, `Admin`, `News Editor`, `News Reviewer`, `Source Manager`, `Marketing Manager`, `Advertisement Manager`, and `Analytics Manager`.

## 3. Publisher RSS Integration & Copyright Compliance
- Add approved RSS/Atom sources under **Publishers & RSS**.
- Outbound feed URLs are validated against SSRF (private/loopback IPs blocked).
- Licensing modes (`summary_only`, `headline_link`) ensure full unlicensed articles are never republished; readers are directed to the original source via **"মূল সংবাদ পড়ুন"**.
- Sensitive topics (elections, crime allegations, communal events, fatalities, health emergencies) are automatically routed to `editorial_review` for human approval.

## 4. Key API Endpoints
- `GET /api/public/bootstrap` — Published articles, active publishers, categories, 8 divisions, 64 districts, active ads.
- `GET /api/news/search?q=...&category=...&district=...&publisher=...&dateFrom=...` — Bengali spelling-variant tolerant search.
- `GET /api/news/:id` — Full article intelligence view with cluster comparison and version history.
- `POST /api/ai/live-search` — Real-time `gemini-4-hydrogen` Google Search grounded briefing with source links.
- `POST /api/analytics/collect` — Privacy-preserving event ingestion (daily-salted session hash, no raw IP storage, PDPA 2026 consent aware).
- `POST /api/admin/auth/setup | /login | /logout` — Scrypt-hashed authentication with rate limiting & optional 2FA.
- `GET/PATCH/DELETE /api/admin/news`, `POST /api/admin/ai/analyze/:id`, `POST /api/admin/publishers/:id/collect`, `GET /api/admin/analytics/export.csv`.

## 5. Build, Test & Backup
- Unit tests: `npx --yes tsx --test src/shared/newsIntelligence.test.ts`
- Type check: `npm run lint`
- Production build: `npm run build`
- Start server: `npm start`
- Backup SQLite (`nextnews.db`) using `sqlite3 nextnews.db ".backup 'backup.db'"` or restore from `docs/schema.sql` on PostgreSQL/Supabase.
