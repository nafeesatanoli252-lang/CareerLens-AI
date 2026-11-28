# Part 1 — Complete Project Overview

## 1.1 What is CareerLens AI?
**CareerLens AI** is a full-stack web application built with **React** (frontend) and **FastAPI + SQLite** (backend) that allows candidates to upload their CV/resume (PDF or DOCX), automatically extract structured career details, review and correct those details, check their public professional profiles (GitHub, LinkedIn, Portfolio) against their CV, and evaluate their skill readiness against target software roles.

## 1.2 What Problem Does It Solve?
1. **Manual profile re-entry:** Job seekers often re-type education, skills, and experience repeatedly across platforms. CareerLens AI extracts these fields from PDF/DOCX CVs (including scanned PDFs via Tesseract OCR) and lets the user verify/edit them.
2. **Unverified or inconsistent profiles:** Candidates frequently have mismatches between their CV and public profiles (GitHub repositories, portfolio websites). CareerLens AI compares public GitHub/portfolio data against CV skills/projects while honestly stating what technical checks can and cannot prove.
3. **Unclear skill readiness:** Beginners often do not know which required skills are missing from their CV for a target role (e.g., Python Developer vs. Frontend Developer). Skill Gap Analysis highlights matched vs. missing skills.

## 1.3 Intended Users
- **University students, fresh graduates, and early-career software/IT candidates** preparing resumes, portfolios, and GitHub profiles.
- **Academic supervisors / evaluators** reviewing a candidate's verified profile snapshot, CV extraction accuracy, and skill gap readiness.

## 1.4 Main Objectives
1. Provide secure multi-user accounts with strict per-user data isolation.
2. Accept, validate, extract, and persistently store PDF and DOCX CVs (with Tesseract OCR fallback for scanned image PDFs).
3. Parse structured candidate fields deterministically without fabricating unverified information.
4. Perform honest, SSRF-safe external verification for GitHub (REST API), LinkedIn (policy-compliant URL check + user-assisted confirmation), and Portfolio websites.
5. Present real database-driven metrics on a SaaS dashboard and compute target-role skill gaps.

## 1.5 Main Modules
1. **Authentication & Security Module** (`backend/security.py`, `frontend/src/pages/AuthPage.jsx`)
2. **Dashboard & Activity Tracking Module** (`backend/main.py:/dashboard`, `frontend/src/pages/DashboardPage.jsx`)
3. **CV Upload, OCR & Structured Extraction Module** (`backend/services/cv_processor.py`, `frontend/src/pages/CVPage.jsx`)
4. **Career Profile Management Module** (`backend/main.py:/profile`, `frontend/src/pages/ProfilePage.jsx`)
5. **Professional Profile Verification Module** (`backend/services/profile_verifier.py`, `frontend/src/pages/VerificationPage.jsx`)
6. **Skill Gap Analysis Module** (`backend/main.py:/skills/gap`, `frontend/src/pages/SkillGapPage.jsx`)

## 1.6 Complete End-to-End System Workflow
1. **Registration / Login:** User registers or logs in via `AuthPage.jsx` -> `POST /auth/register` or `POST /auth/login`. Backend hashes password with PBKDF2-SHA256, creates an empty `CareerProfile`, issues a Bearer token (`auth_tokens` table), and logs an `ActivityLog` entry.
2. **Dashboard Initialization:** `DashboardPage.jsx` calls `GET /dashboard` with the Bearer token, displaying live CV status, skill count, verification count, profile completion percentage, and recent activity.
3. **CV Upload & Extraction:** User uploads a `.pdf` or `.docx` file on `CVPage.jsx` -> `POST /upload-cv`. Backend validates extension/size/magic bytes, extracts text (`pypdf`, `python-docx`, or `pypdfium2` + `pytesseract` OCR), parses structured fields via regex/rules (`extract_structured_cv_data`), saves the file in `backend/uploads/user_<id>/`, stores a `CVRecord`, and optionally syncs fields into `CareerProfile`.
4. **CV Review & Optional AI Analysis:** User edits extracted fields (`PUT /cvs/{cv_id}/extracted`) or optionally clicks **AI Career Review** (`POST /analyze-cv`, active only if `GEMINI_API_KEY` is configured).
5. **Profile Management:** User refines headline, location, target role, skills, education, experience, projects, and certifications via `ProfilePage.jsx` -> `PUT /profile`.
6. **Professional Profile Verification:** User submits GitHub (`POST /profiles/verify/github`), LinkedIn (`POST /profiles/verify/linkedin` + `POST /profiles/linkedin/confirm`), and Portfolio (`POST /profiles/verify/portfolio`) on `VerificationPage.jsx`. Results and CV comparisons persist in `profile_verifications`.
7. **Skill Gap Analysis:** User selects a target role on `SkillGapPage.jsx` -> `GET /skills/gap?career=...`, comparing saved `CareerProfile.skills` against `CAREER_SKILL_TRACKS`.
8. **Logout:** User clicks **Sign Out** -> `POST /auth/logout` deletes the hashed token from `auth_tokens` and clears `localStorage`.

## 1.7 Implementation Status Classification

| Status | Details Verified from Code |
|---|---|
| **Fully Implemented** | Auth (`register`, `login`, `logout`, `me`); PDF/DOCX CV upload & validation; Tesseract OCR fallback; deterministic CV field extraction; CV history, edit & delete; SQLite + SQLAlchemy persistence & user isolation; Career Profile CRUD; live GitHub REST API check + CV comparison; LinkedIn URL validation + user-assisted confirmation; SSRF-safe Portfolio check + CV comparison; real Dashboard & Activity Log; Skill Gap Analysis (5 roles) |
| **Partially Implemented** | LinkedIn profile reading (official OAuth flow is not wired; only `LINKEDIN_CLIENT_ID` env check + URL validation + user-assisted confirmation are implemented); Skill Gap target careers (5 fixed tracks in `CAREER_SKILL_TRACKS`) |
| **Optional** | Gemini AI narrative CV analysis (`POST /analyze-cv` requires `GEMINI_API_KEY`; returns HTTP `503` if unset); `GITHUB_TOKEN` (optional higher GitHub rate limit); `TESSERACT_CMD` (optional override for Tesseract binary path) |
| **Not Implemented** | Automated job/opportunity recommendations; live LinkedIn OAuth login/scraping; trained NLP/ML models (spaCy, NLTK, BERT, scikit-learn); Alembic database migrations; email verification or password reset |

## 1.8 Project Scope & Limitations
- **Scope:** Core first-30% employability foundation—account isolation, real document ingestion (PDF/DOCX/OCR), structured profile review, honest external link verification, and rule-based skill gap matching.
- **Limitations:**
  - CV parsing uses deterministic regex, section-heading aliases, and a 56-item canonical skill lexicon (`CANONICAL_SKILLS`), so unusual resume formats or non-English CVs may miss fields (which is why manual review/editing is provided).
  - Unauthenticated GitHub API requests are rate-limited to 60 requests/hour by GitHub unless `GITHUB_TOKEN` is set.
  - LinkedIn restricts automated profile access; technical URL checks never prove identity or employment history.
  - Legacy scratch script `backend/testpdf.py` references a non-existent `"nafeesa cv.pdf"` and is unrelated to the live API.

---

# Part 2 — Technology Stack

| Technology / Library | Installed Version | Category | Purpose | Exact Location Used | Why Used in CareerLens AI |
|---|---|---|---|---|---|
| **Python** | `3.12.10` | Language | Backend runtime | `backend/` | Rich ecosystem for FastAPI, PDF/DOCX parsing, OCR, and SQLAlchemy |
| **JavaScript (ES Modules) / JSX** | ES2022+ | Language | Frontend UI logic | `frontend/src/` | Standard language for React + Vite single-page applications |
| **React / React DOM** | `19.3.1` | Frontend Framework | Component-based SPA UI | `frontend/src/App.jsx`, `pages/`, `components/` | Reactive forms, dashboard state, and modular page architecture |
| **React Router DOM** | `7.18.6` | Frontend Routing | Client-side navigation | `frontend/src/App.jsx`, `Layout.jsx`, `DashboardPage.jsx`, `CVPage.jsx`, `SkillGapPage.jsx` | Multi-module navigation across `/`, `/cv`, `/profile`, `/verifications`, `/skills` |
| **Lucide React** | `1.76.0` | UI Icons | Vector icon components | All frontend pages & `Layout.jsx` | Clean SaaS iconography without heavy CSS icon fonts |
| **Vite** | `8.3.8` | Build Tool | Dev server & production bundler | `frontend/vite.config.js`, `frontend/package.json` | Fast HMR development server and optimized production bundle |
| **ESLint** | `10.15.0` | Code Quality | Frontend static linting | `frontend/eslint.config.js` | Enforces JS/React Hooks rules before builds |
| **FastAPI** | `0.165.0` | Backend Framework | REST API routing, dependency injection, OpenAPI | `backend/main.py`, `backend/security.py` | High-performance typed Python API with automatic request validation |
| **Uvicorn** | `0.55.0` | ASGI Server | Serves FastAPI application | `backend/.venv/Scripts/uvicorn.exe` | Standard ASGI web server for FastAPI |
| **Pydantic** | `2.14.4` | Schema Validation | Request/response models & validators | `backend/schemas.py` | Validates emails, password lengths, field sizes, and JSON payloads |
| **SQLite** | Built into Python 3.12 | Database | Relational persistent storage | `backend/careerlens.db` (via `DATABASE_URL`) | Zero-setup file-based SQL database ideal for local/FYP deployment |
| **SQLAlchemy** | `2.1.9` | ORM | Python classes mapped to SQL tables | `backend/database.py`, `backend/models.py`, `backend/main.py` | Safe parameterized queries, relationships, and cascade deletes |
| **Fetch API** | Browser built-in | API Communication | HTTP JSON & `FormData` requests | `frontend/src/api.js` | Native browser client sending Bearer auth headers and multipart file uploads |
| **PBKDF2-SHA256 & SHA-256 (`hashlib`, `hmac`, `secrets`)** | Python stdlib | Authentication & Cryptography | Password hashing & token digest storage | `backend/security.py` | Secure password salting/hashing and revocable session tokens with zero C-extension issues |
| **pypdf** | `7.2.0` | CV Processing (PDF) | Reads PDF metadata, encryption flag, and text layer | `backend/services/cv_processor.py` (`_extract_pdf_text`) | Fast pure-Python text extraction from standard PDFs |
| **python-docx** | `1.2.0` | CV Processing (DOCX) | Extracts paragraphs and table rows from `.docx` | `backend/services/cv_processor.py` (`_extract_docx_text`) | Reliable extraction of Microsoft Word resume text |
| **pypdfium2** | `5.15.2` | PDF Rendering | Renders scanned PDF pages to images | `backend/services/cv_processor.py` (`_extract_pdf_text`) | Converts image-only PDF pages to PIL images for OCR |
| **Tesseract OCR + pytesseract** | Tesseract `5.4.0.20240606` / `pytesseract 0.3.13` | OCR Engine | Optical Character Recognition on rendered PDF pages | `backend/services/cv_processor.py`, `backend/config.py` | Extracts text from scanned/image-based PDFs when `pypdf` yields < 20 non-whitespace chars |
| **Pillow** | `13.0.0` | Image Processing | Image representation for OCR & test PDF generation | `backend/services/cv_processor.py`, `backend/tests/test_careerlens.py` | Bridges `pypdfium2` page bitmaps to `pytesseract` |
| **Python `re` (Regular Expressions) & Rule-Based String Parsing** | Python stdlib | Information Extraction | Pattern matching for email, phone, URLs, headings, skills | `backend/services/cv_processor.py`, `backend/services/profile_verifier.py` | Deterministic offline extraction without external ML dependencies |
| **httpx** | `0.29.0` | HTTP Client / External APIs | GitHub REST API calls & SSRF-safe portfolio HTTP GET | `backend/security.py`, `backend/services/profile_verifier.py` | Synchronous HTTP client with explicit timeouts and disabled auto-redirects |
| **BeautifulSoup4** | `4.15.0` | HTML Parsing | Extracts `<title>`, meta description, headings, links, visible text | `backend/services/profile_verifier.py` (`verify_portfolio_url`) | Parses public portfolio HTML pages safely after stripping scripts/styles |
| **google-genai** | `3.6.1` | Optional External AI API | Optional Gemini career review (`POST /analyze-cv`) | `backend/main.py` (`analyze_cv`) | Generates optional narrative strengths/weaknesses if `GEMINI_API_KEY` is provided |
| **python-dotenv & python-multipart** | `1.2.4` / `0.0.34` | Config & File Upload | Loads `.env` variables; parses `multipart/form-data` uploads | `backend/config.py`, `backend/main.py` | Environment separation and FastAPI `UploadFile` handling |
| **pytest** | `9.2.0` | Testing Tool | Automated backend integration & unit test runner | `backend/tests/test_careerlens.py` | Verifies auth, isolation, PDF/DOCX/OCR extraction, SSRF, and live API checks |

> **Explicit Verification Note:** The codebase does **not** use `spaCy`, `NLTK`, `BERT`, `Transformers`, `scikit-learn`, or any trained machine learning model.

---

# Part 3 — Complete Frontend Explanation

## 3.1 Routing & Architecture Overview
- **Entry Point:** `frontend/src/main.jsx` mounts `<App />` inside `<StrictMode>`.
- **Root State & Auth Guard (`frontend/src/App.jsx`):**
  - Checks `getStoredToken()` (`localStorage` key `"careerlens_auth_token"`) on load and calls `api.getMe()` (`GET /auth/me`) to restore the session.
  - Listens for the custom `"careerlens:unauthorized"` window event dispatched by `api.js` on HTTP `401` so expired tokens automatically log the user out cleanly.
  - If `user` is `null`, renders `<AuthPage />`. When authenticated, wraps routes in `<BrowserRouter>` and `<Layout>`:
    - `/` -> `DashboardPage`
    - `/cv` -> `CVPage`
    - `/profile` -> `ProfilePage`
    - `/verifications` -> `VerificationPage`
    - `/skills` -> `SkillGapPage`
    - `*` -> `<Navigate to="/" replace />`
- **State Management:** Local React `useState` + `useEffect` + `useCallback` hooks per page, backed by persistent backend API calls via `frontend/src/api.js` (no Redux/Context library needed; `localStorage` is only used for the auth token).

## 3.2 Component & Function Reference

| File Path | Component / Function | Purpose | Input | Output | Backend Interaction |
|---|---|---|---|---|---|
| `frontend/src/api.js` | `request(path, options)` & `api` object | Centralized HTTP client attaching Bearer token & surfacing errors | Endpoint path, `fetch` options / JSON or `FormData` payload | Parsed JSON response or throws `Error` with server `detail` | Calls all 21 FastAPI endpoints at `VITE_API_BASE_URL` (default `http://127.0.0.1:8000`) |
| `frontend/src/api.js` | `getStoredToken()` / `setStoredToken(token)` | Reads/persists auth token in `localStorage` | `token: string` | Token string or `void` | Supplies `Authorization: Bearer <token>` header |
| `frontend/src/App.jsx` | `App()`, `handleAuthSuccess`, `handleLogout` | Session restoration, auth gating, and router setup | Stored token / auth form result | `<AuthPage />` or `<Layout><Routes /></Layout>` | Calls `api.getMe()` on mount and `api.logout()` (`POST /auth/logout`) on sign out |
| `frontend/src/components/Layout.jsx` | `Layout({ user, onLogout, children })` | Shared deep-navy sidebar navigation, user avatar pill, sign-out button | `user` object, `onLogout` callback, page children | Consistent SaaS shell around active route | Triggers `onLogout` when Sign Out is clicked |
| `frontend/src/components/StatusBadge.jsx` | `StatusBadge({ status })` | Color-coded badge for honest verification statuses | `status` string | Styled `<span className="badge ...">` | Pure UI component rendering backend `verification_status` |
| `frontend/src/pages/AuthPage.jsx` | `AuthPage({ onAuthSuccess })`, `handleSubmit` | Sign In / Create Account tabs with client-side email, name (>=2), password (>=8) checks | User form input (`fullName`, `email`, `password`) | Authenticated session callback `onAuthSuccess(token, user)` | Calls `api.register()` (`POST /auth/register`) or `api.login()` (`POST /auth/login`) |
| `frontend/src/pages/DashboardPage.jsx` | `DashboardPage()`, `loadDashboard()` | Displays real DB metrics, CV status, profile snapshot, verification badges, and recent activity | None (uses authenticated session) | Dashboard UI with loading, error+retry, and empty states | Calls `api.getDashboard()` (`GET /dashboard`) |
| `frontend/src/pages/CVPage.jsx` | `CVPage()`, `handleFileChange`, `handleUpload`, `handleSelectCV`, `handleDeleteCV`, `handleSaveExtracted`, `handleGeminiAnalysis` | Validates PDF/DOCX (<=5 MB, non-empty), uploads CV, lists history, allows reviewing/editing extracted fields, triggers optional Gemini analysis | Selected `File`, review form fields, `applyToProfile` checkbox | Updated CV list, active CV raw text, editable structured fields | Calls `uploadCV`, `listCVs`, `getCV`, `updateCVExtracted`, `deleteCV`, `analyzeCV` |
| `frontend/src/pages/ProfilePage.jsx` | `ProfilePage()`, `handleSave` | Loads and updates persistent `CareerProfile` fields (`full_name` required) | Editable form fields & comma/newline lists | Success/error alert & saved profile state | Calls `api.getProfile()` (`GET /profile`) and `api.updateProfile()` (`PUT /profile`) |
| `frontend/src/pages/VerificationPage.jsx` | `VerificationPage()`, `handleGitHubVerify`, `handleLinkedInVerify`, `handleLinkedInConfirm`, `handlePortfolioVerify` | Submits GitHub, LinkedIn, and Portfolio URLs, displays honest limitation banner, LinkedIn confirmation checkbox/note, and CV comparison details | GitHub username/URL, LinkedIn URL + confirmation, Portfolio URL | Verification cards with status badges & public data | Calls `listVerifications`, `verifyGitHub`, `verifyLinkedIn`, `confirmLinkedIn`, `verifyPortfolio` |
| `frontend/src/pages/SkillGapPage.jsx` | `SkillGapPage()`, `handleCareerChange` | Compares DB-saved profile skills against selected career role | `career` dropdown value | Readiness progress bar, matched skills, missing skills | Calls `api.getSkillGap(career)` (`GET /skills/gap?career=...`) |

---

# Part 4 — Complete Backend Explanation

## 4.1 Backend Files & Responsibilities
- [backend/config.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/config.py): Loads `backend/.env` via `python-dotenv`, resolves `DATABASE_URL` (default `sqlite:///./careerlens.db`), `FRONTEND_ORIGINS` (5173 & 5174), `MAX_CV_FILE_SIZE_BYTES` (5 MB), `UPLOAD_DIR` (`backend/uploads`), optional `GEMINI_API_KEY` / `GITHUB_TOKEN` / `LINKEDIN_CLIENT_ID`, and `resolve_tesseract_cmd()` (checks env, `PATH`, and Windows standard Tesseract folders).
- [backend/database.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/database.py): Configures SQLAlchemy `engine`, `SessionLocal`, `Base`, `init_db()` (`Base.metadata.create_all`), and `get_db()` session dependency.
- [backend/models.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/models.py): Defines all 6 SQLAlchemy ORM models (`User`, `AuthToken`, `CVRecord`, `CareerProfile`, `ProfileVerification`, `ActivityLog`) and `utcnow()`.
- [backend/schemas.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/schemas.py): Defines Pydantic v2 request/response schemas and field validators (`RegisterRequest`, `LoginRequest`, `ExtractedCVDataUpdate`, `CareerProfileUpdate`, `CVAnalyzeRequest`, verification requests).
- [backend/security.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/security.py): Implements PBKDF2-SHA256 password hashing (`200,000` iterations), SHA-256 token hashing, `get_current_user` Bearer guard, SSRF URL/DNS/IP validation (`validate_public_url`, `_validate_ip_address`), and safe HTTP redirect-checking (`safe_http_get`).
- [backend/services/cv_processor.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/services/cv_processor.py): Validates PDF/DOCX files, extracts raw text (`pypdf`, `python-docx`), runs Tesseract OCR fallback (`pypdfium2` + `pytesseract`), and extracts structured career fields (`extract_structured_cv_data`).
- [backend/services/profile_verifier.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/services/profile_verifier.py): Implements `verify_github_profile`, `verify_linkedin_profile`, `verify_portfolio_url`, and `_compare_with_cv` with `IDENTITY_DISCLAIMER`.
- [backend/main.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/main.py): FastAPI application entry point, `lifespan` calling `init_db()`, CORS middleware, `CAREER_SKILL_TRACKS`, helper formatters, and all 21 API endpoints.
- [backend/tests/test_careerlens.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/tests/test_careerlens.py): 7 comprehensive pytest integration/unit tests using isolated temporary SQLite DB and upload folder.
- [backend/testpdf.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/testpdf.py): Legacy standalone test snippet referencing `"nafeesa cv.pdf"` (unused by the application).

## 4.2 Complete Backend API Endpoint Table

| Method | Endpoint | Purpose | Request Params / Body | Response | Auth | Backend Function | Related DB Table(s) |
|---|---|---|---|---|---|---|---|
| `GET` | `/` | Root service banner | None | `{message, status, version}` | Public | `home()` | None |
| `GET` | `/health` | Check API, OCR, Gemini readiness | None | `{status, ocr_available, gemini_configured}` | Public | `health_check()` | None |
| `POST` | `/auth/register` | Create user & profile, issue token | JSON `RegisterRequest` (`email`, `full_name`, `password`) | `201` `{token, user}` | Public | `register()` | `users`, `career_profiles`, `auth_tokens`, `activity_logs` |
| `POST` | `/auth/login` | Verify password, issue token | JSON `LoginRequest` (`email`, `password`) | `200` `{token, user}` | Public | `login()` | `users`, `career_profiles`, `auth_tokens`, `activity_logs` |
| `POST` | `/auth/logout` | Revoke active session token | `Authorization: Bearer` header | `{message}` | Bearer | `logout()` | `auth_tokens` |
| `GET` | `/auth/me` | Return current user profile | None | `UserResponse` (`id`, `email`, `full_name`, `created_at`) | Bearer | `me()` | `users`, `auth_tokens` |
| `GET` | `/dashboard` | Aggregate dashboard summary | None | `{user, cv_summary, career_profile, stats, verifications, recent_activity}` | Bearer | `get_dashboard()` | `career_profiles`, `cv_records`, `profile_verifications`, `activity_logs` |
| `POST` | `/upload-cv` | Upload, validate, extract, OCR & save CV | Multipart `file` (PDF/DOCX), `apply_to_profile` (bool) | `201` `{message, cv, filename, pages, extraction_method, ocr_used, extracted_text, extracted_data}` | Bearer | `upload_cv()` | `cv_records`, `career_profiles`, `activity_logs` |
| `GET` | `/cvs` | List user's uploaded CVs | None | `{cvs: [...]}` (without `raw_text`) | Bearer | `list_cvs()` | `cv_records` |
| `GET` | `/cvs/{cv_id}` | Fetch one CV owned by user | Path `cv_id: int` | `{cv}` (includes `extracted_text[:12000]`) | Bearer | `get_cv()` | `cv_records` |
| `PUT` | `/cvs/{cv_id}/extracted` | Save user-corrected CV fields | Path `cv_id`, JSON `ExtractedCVDataUpdate` | `{message, cv}` | Bearer | `update_cv_extracted_data()` | `cv_records`, `career_profiles`, `activity_logs` |
| `DELETE` | `/cvs/{cv_id}` | Delete CV record & disk file | Path `cv_id: int` | `{message}` | Bearer | `delete_cv()` | `cv_records`, `activity_logs` |
| `POST` | `/analyze-cv` | Optional Gemini career review | JSON `CVAnalyzeRequest` (`extracted_text`, optional `cv_id`) | Structured Gemini JSON + `analysis` text (`503` if no API key) | Bearer | `analyze_cv()` | `cv_records`, `activity_logs` |
| `GET` | `/profile` | Fetch user's `CareerProfile` | None | `{profile}` | Bearer | `get_career_profile()` | `career_profiles` |
| `PUT` | `/profile` | Update user's `CareerProfile` | JSON `CareerProfileUpdate` | `{message, profile}` | Bearer | `update_career_profile()` | `career_profiles`, `users`, `activity_logs` |
| `GET` | `/profiles/verifications` | List user's verification checks | None | `{verifications: [...]}` | Bearer | `list_verifications()` | `profile_verifications` |
| `POST` | `/profiles/verify/github` | Check GitHub via REST API & compare | JSON `GitHubVerifyRequest` (`url_or_username`) | `{verification}` | Bearer | `verify_github()` | `profile_verifications`, `career_profiles`, `activity_logs` |
| `POST` | `/profiles/verify/linkedin` | Validate LinkedIn URL (no scraping) | JSON `LinkedInVerifyRequest` (`url`) | `{verification}` (`User Confirmation Required`) | Bearer | `verify_linkedin()` | `profile_verifications`, `career_profiles`, `activity_logs` |
| `POST` | `/profiles/linkedin/confirm` | Save user-assisted LinkedIn confirmation | JSON `LinkedInConfirmRequest` (`url`, `confirmed`, `confirmation_note`) | `{verification}` (`URL Valid` if confirmed) | Bearer | `confirm_linkedin()` | `profile_verifications`, `career_profiles`, `activity_logs` |
| `POST` | `/profiles/verify/portfolio` | SSRF-safe HTTP GET & metadata match | JSON `PortfolioVerifyRequest` (`url`) | `{verification}` | Bearer | `verify_portfolio()` | `profile_verifications`, `career_profiles`, `activity_logs` |
| `GET` | `/skills/gap` | Compare profile skills to target track | Query `career: str` | `{career, available_careers, profile_skills, required_skills, matched_skills, missing_skills, readiness_percent}` | Bearer | `skill_gap_analysis()` | `career_profiles` |

## 4.3 Request–Response Lifecycle (React -> FastAPI -> SQLite)
1. **React UI Action:** User interacts with a page (e.g., submitting a form or uploading a file) which calls a method on `api` in `frontend/src/api.js`.
2. **HTTP Request:** `request()` reads `careerlens_auth_token` from `localStorage`, sets `Authorization: Bearer <token>` and `Content-Type: application/json` (or `FormData` boundary), and calls `fetch("http://127.0.0.1:8000/...")`.
3. **CORS & Routing (FastAPI):** `CORSMiddleware` validates the frontend origin; FastAPI matches the route and validates the JSON body via Pydantic (`schemas.py`).
4. **Authentication Dependency:** `get_current_user` hashes the Bearer token with SHA-256, queries `auth_tokens` via SQLAlchemy `Session` (`get_db()`), verifies expiry, and loads the `User` row.
5. **Business Logic & Services:** The route calls services (`cv_processor.py` or `profile_verifier.py`), filtering all DB queries by `user_id == current_user.id`.
6. **Database Persistence:** SQLAlchemy commits changes (`db.commit()`, `db.refresh(...)`) to `backend/careerlens.db` and closes the session in `get_db()`'s `finally` block.
7. **Response Handling:** FastAPI serializes the dictionary/Pydantic response as JSON; `api.js` checks `response.ok`, dispatches `careerlens:unauthorized` on `401`, or returns JSON to the React component to update state.
