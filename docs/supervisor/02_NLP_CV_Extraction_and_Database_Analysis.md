# Part 5 — NLP and CV Extraction Deep Analysis

This section explains exactly how CareerLens AI processes uploaded CVs based on [backend/services/cv_processor.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/services/cv_processor.py) and [backend/main.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/main.py).

## 5.1 Step-by-Step Answers to Supervisor Questions

1. **How does the system receive an uploaded CV?**
   - In `frontend/src/pages/CVPage.jsx`, `api.uploadCV(selectedFile, applyToProfile)` wraps the file in `FormData` (`file`, `apply_to_profile`) and sends `POST /upload-cv`.
   - In `backend/main.py`, `upload_cv(file: UploadFile = File(...), apply_to_profile: bool = Form(True), ...)` reads raw bytes via `contents = await file.read()` and sanitizes the filename with `Path(file.filename or "").name`.

2. **How does it identify PDF and DOCX files?**
   - `extract_cv_text(filename, contents)` in `backend/services/cv_processor.py` performs two layers of checks:
     1. **Extension check:** `lower_name.endswith(".pdf")` or `.endswith(".docx")` (anything else raises `CVProcessingError` -> HTTP `400`).
     2. **Empty & size check:** rejects `0`-byte files (`if not contents`) and files exceeding `MAX_CV_FILE_SIZE_BYTES` (`5 MB`).
     3. **Magic-byte / internal structure check:**
        - PDF (`_extract_pdf_text`): requires `contents.startswith(b"%PDF-")`.
        - DOCX (`_extract_docx_text`): requires ZIP header `contents.startswith(b"PK\x03\x04")` and verifies `"word/document.xml"` exists inside `zipfile.ZipFile(BytesIO(contents))`.

3. **Which exact library extracts text from PDF?**
   - **`pypdf`** (`from pypdf import PdfReader`). Inside `_extract_pdf_text()`, it instantiates `reader = PdfReader(BytesIO(contents))`, checks `reader.is_encrypted` (raising an error if password-protected), verifies `len(reader.pages) > 0`, and extracts text with `[page.extract_text() or "" for page in reader.pages]`.

4. **Which exact library extracts text from DOCX?**
   - **`python-docx`** (`import docx`). Inside `_extract_docx_text()`, `document = docx.Document(BytesIO(contents))` extracts non-empty `document.paragraphs` and iterates `document.tables` rows/cells (deduplicating cell text with `dict.fromkeys(cells)` joined by `" | "`).

5. **How does scanned PDF processing work?**
   - After `pypdf` extracts text, `_extract_pdf_text()` strips whitespace (`len(re.sub(r"\s+", "", extracted_text))`).
   - If fewer than **20 non-whitespace characters** are found (meaning the PDF is likely a scanned image or image-only export), the backend automatically triggers the **Tesseract OCR fallback**.

6. **Which OCR functions and libraries are used?**
   - `resolve_tesseract_cmd()` (`backend/config.py`) locates `tesseract.exe` (via `TESSERACT_CMD`, system `PATH`, or `C:\Program Files\Tesseract-OCR\tesseract.exe`). If unavailable, it raises a descriptive `CVProcessingError` instead of crashing.
   - **`pypdfium2`** (`pdfium.PdfDocument(BytesIO(contents))`) renders up to `15` pages (`min(len(pdf_doc), 15)`) at `scale=2` into bitmaps (`page.render(scale=2)` -> `.to_pil()` using **Pillow**).
   - **`pytesseract`** (`pytesseract.image_to_string(pil_image)`) runs Tesseract OCR on each rendered page image and joins non-empty page texts.

7. **What happens after raw text is extracted?**
   - `upload_cv()` in `backend/main.py` passes `extraction["raw_text"]` to `extract_structured_cv_data(raw_text)` in `backend/services/cv_processor.py`.

8. **Which exact functions identify each structured field?**
   All extraction functions live in [backend/services/cv_processor.py](file:///F:/CareerLens-AI-main/CareerLens-AI-main/backend/services/cv_processor.py):
   - **Section splitting:** `_split_sections(raw_text)` with `_match_section(line)` and `_normalize_heading(line)` groups lines into `header`, `summary`, `skills`, `education`, `experience`, `projects`, and `certifications` using `SECTION_ALIASES` (plus inline `Header: value` handling).
   - **Email:** `EMAIL_RE.search(raw_text)` inside `extract_structured_cv_data()`.
   - **Phone number:** `_extract_phone(raw_text)` using `PHONE_RE` and validating `7 <= len(digits) <= 15`.
   - **Full name:** `_extract_name(raw_text, sections["header"], email)` checks explicit `Name:`/`Full Name:` labels, then top non-numeric/non-URL/non-email header lines of 2–4 alphabetic words (excluding `HEADER_IGNORE_WORDS`), then email local-part fallback, then first 5 lines.
   - **Skills:** `_extract_skills(raw_text, sections["skills"])` splits explicit `Skills` section lines on `, | ; / •` AND scans the entire CV text case-insensitively with boundary regexes against the 56-item `CANONICAL_SKILLS` list.
   - **Summary:** `" ".join(sections["summary"]).strip()[:1000]` inside `extract_structured_cv_data()`.
   - **Education:** `_clean_entries(sections["education"])` with a degree-keyword regex fallback (`B.S.`, `B.Sc.`, `M.S.`, `Bachelor`, `Master`, `Ph.D`, `University`, `Institute of`) if no `Education` header was detected.
   - **Work Experience, Projects, Certifications:** `_clean_entries(sections["experience"])`, `_clean_entries(sections["projects"])`, and `_clean_entries(sections["certifications"])` (strip leading bullets, deduplicate, cap at 12 entries).
   - **URLs (GitHub, LinkedIn, Portfolio):** `URL_RE.findall(raw_text)` categorized by `"github.com/"` and `"linkedin.com/"` inside `extract_structured_cv_data()`.

9. **Are regular expressions used?**
   - **Yes.** Python's built-in `re` module is the backbone of field extraction (`EMAIL_RE`, `PHONE_RE`, `URL_RE`, heading normalization, bullet stripping, word-boundary skill matching, and degree fallback).

10. **Are keyword matching, rule-based parsing, text cleaning, tokenization, or other NLP techniques used?**
    - **Text cleaning & normalization:** stripping whitespace, normalizing heading punctuation (`_normalize_heading`), stripping bullet characters (`_clean_entries`).
    - **Rule-based section parsing:** heading alias matching (`SECTION_ALIASES`) + stateful line grouping (`_split_sections`).
    - **Keyword / dictionary matching:** case-insensitive boundary matching against `CANONICAL_SKILLS` and degree keywords.
    - **Simple whitespace/regex tokenization (for comparison, not ML):** in `backend/services/profile_verifier.py`, `_name_tokens(value)` extracts `[A-Za-z]{2,}` lowercase tokens to compare CV names against GitHub/LinkedIn/Portfolio names, and `_compare_with_cv()` matches CV skills/projects against public profile text.

11. **Is there any dedicated NLP library?**
    - **No.** There is no `spaCy`, `NLTK`, `Transformers`, `Gensim`, or `Stanza` anywhere in `requirements.txt` or Python imports.

12. **Is there any trained machine learning model?**
    - **No.** Core extraction and skill-gap comparison are 100% deterministic and rule-based.

13. **Is Gemini API involved in core CV extraction or only a separate optional endpoint?**
    - **Separate optional endpoint only.** `POST /upload-cv` extracts text and structured fields **without** calling Gemini. Gemini (`google-genai`) is invoked **only** when the user explicitly clicks **AI Career Review** (`POST /analyze-cv` in `backend/main.py`), and only if `GEMINI_API_KEY` is configured in `backend/.env` (otherwise returning HTTP `503`).

14. **Which functions save extracted information into the database?**
    - `upload_cv()` in `backend/main.py`: writes the file to `backend/uploads/user_<id>/<uuid>.<ext>`, inserts `CVRecord` (including `raw_text` and `extracted_data` JSON), and if `apply_to_profile` is `True`, updates `CareerProfile` and logs `"CV Processed"` in `ActivityLog`.
    - `update_cv_extracted_data()` in `backend/main.py`: saves user edits to `CVRecord.extracted_data`, optionally syncs to `CareerProfile`, and logs `"CV Data Reviewed"`.

15. **What happens if extraction fails?**
    - `extract_cv_text()` raises `CVProcessingError` with a specific reason (unsupported extension, empty file, >5 MB, missing `%PDF-` / `word/document.xml`, encrypted PDF, zero pages, Tesseract unavailable, or empty text even after OCR).
    - `upload_cv()` catches `CVProcessingError`, logs `"CV Upload Failed"` (`status="error"`) into `activity_logs`, does **not** save any broken `CVRecord` or disk file, and returns HTTP `400` (`detail`) which `CVPage.jsx` displays as a red error alert.

## 5.2 Implemented CV Processing Pipeline

```text
CV Upload (POST /upload-cv)
  -> File Validation (extension, >0 bytes, <=5 MB, %PDF- / PK+document.xml, unencrypted)
  -> Text Extraction (pypdf for PDF | python-docx for DOCX)
  -> OCR Fallback if PDF text < 20 chars (pypdfium2 render @ 2x + pytesseract / Tesseract 5.4)
  -> Text Processing (_normalize_heading, _split_sections, _clean_entries)
  -> Rule-Based Information Extraction (extract_structured_cv_data: regex + CANONICAL_SKILLS + aliases)
  -> Structured Data JSON (full_name, email, phone, summary, skills, education, experience, projects, certifications, detected_links)
  -> Database Storage (CVRecord + CareerProfile sync + ActivityLog in SQLite + file saved under backend/uploads/user_<id>/)
  -> Frontend Display (CVPage.jsx raw text box + editable review form + DashboardPage.jsx snapshot)
```

## 5.3 Conceptual Distinction (Important for FYP Defense)
- **Text Extraction (`pypdf` / `python-docx`):** Reads digital characters and XML paragraphs already embedded inside the file.
- **OCR (`pypdfium2` + `pytesseract`):** Converts scanned pixel images into machine-readable text characters.
- **Rule-Based Information Extraction (`re` + `SECTION_ALIASES` + `CANONICAL_SKILLS`):** Uses deterministic patterns and keyword dictionaries to label fields from text.
- **NLP / Machine Learning (Not used locally):** Statistical or neural language models (like spaCy NER or BERT) trained on labeled datasets. Note that optional `POST /analyze-cv` delegates narrative career advice to Google's external Gemini LLM when configured.

## 5.4 How to Demonstrate This Pipeline Live to Your Supervisor
1. Open `backend/services/cv_processor.py` in VS Code and show:
   - Lines `151–244`: `extract_cv_text` and `_extract_pdf_text` (text layer vs. `pypdfium2` + `pytesseract` fallback).
   - Lines `247–285`: `_extract_docx_text` (`zipfile` + `python-docx`).
   - Lines `303–476`: `_split_sections` and `extract_structured_cv_data`.
2. Run the automated tests showing real PDF, DOCX, encrypted PDF, corrupted file, and real Tesseract OCR execution:
   ```cmd
   cd /d F:\CareerLens-AI-main\CareerLens-AI-main\backend
   .venv\Scripts\pytest.exe -v -k "cv or ocr"
   ```
3. In the running web UI (`http://localhost:5173` -> **CV Upload & Review**), upload a digital PDF or DOCX, point out `Method: pdf_text` or `docx`, edit a skill, click **Save Reviewed Details**, and show the updated skill appearing on the **Dashboard** and **Skill Gap Analysis** pages.

---

# Part 6 — Database and SQL Analysis

## 6.1 Database Engine, ORM & Isolation Design
- **Database:** **SQLite** (via Python's built-in `sqlite3` driver).
- **File Location:** `F:/CareerLens-AI-main/CareerLens-AI-main/backend/careerlens.db` (configured in `backend/config.py` via `DATABASE_URL`).
- **ORM:** **SQLAlchemy 2.1.9** (`DeclarativeBase`, `Mapped`, `mapped_column`, `relationship`). ORM maps Python classes in `backend/models.py` directly to SQLite tables so queries use Python objects and parameterized SQL statements instead of raw string concatenation.
- **Table Creation:** On FastAPI startup, `lifespan()` in `backend/main.py` calls `init_db()` in `backend/database.py`, which runs `Base.metadata.create_all(bind=engine)`.
- **User Data Isolation:** Every user-owned table (`auth_tokens`, `cv_records`, `career_profiles`, `profile_verifications`, `activity_logs`) carries `user_id` as a `FOREIGN KEY` referencing `users.id` with `ON DELETE CASCADE`. Every protected route injects `current_user = Depends(get_current_user)` and filters queries by `user_id == current_user.id` (verified by `test_auth_and_user_isolation` returning HTTP `404` for cross-user CV access).

## 6.2 Complete Table & Model Reference (`backend/models.py`)

### 1. `users` (Model: `User`)
- **Primary Key:** `id` (`INTEGER`, indexed)
- **Columns:** `email` (`VARCHAR(255)`, `UNIQUE`, `NOT NULL`, indexed), `full_name` (`VARCHAR(200)`, `NOT NULL`), `password_hash` (`VARCHAR(255)`, `NOT NULL`), `created_at` (`DATETIME`), `updated_at` (`DATETIME`)
- **Relationships:** One-to-Many with `AuthToken`, `CVRecord`, `ProfileVerification`, `ActivityLog`; One-to-One (`uselist=False`) with `CareerProfile` (all `cascade="all, delete-orphan"`).
- **Purpose:** Stores registered accounts and salted PBKDF2-SHA256 password hashes.

### 2. `auth_tokens` (Model: `AuthToken`)
- **Primary Key:** `id` (`INTEGER`)
- **Foreign Key:** `user_id` -> `users.id` (`ON DELETE CASCADE`, indexed)
- **Columns:** `token_hash` (`VARCHAR(64)`, `UNIQUE`, `NOT NULL`, indexed), `created_at` (`DATETIME`), `expires_at` (`DATETIME`, `NOT NULL`)
- **Purpose:** Stores SHA-256 hashes of active Bearer tokens for session validation and server-side logout revocation.

### 3. `cv_records` (Model: `CVRecord`)
- **Primary Key:** `id` (`INTEGER`, indexed)
- **Foreign Key:** `user_id` -> `users.id` (`ON DELETE CASCADE`, indexed)
- **Columns:** `original_filename` (`VARCHAR(255)`), `stored_filename` (`VARCHAR(255)`), `file_type` (`VARCHAR(20)`), `file_size` (`INTEGER`), `page_count` (`INTEGER`), `extraction_method` (`VARCHAR(40)`), `ocr_used` (`BOOLEAN`), `processing_status` (`VARCHAR(40)`), `raw_text` (`TEXT`), `extracted_data` (`JSON`), `ai_analysis` (`JSON`, nullable), `created_at` (`DATETIME`), `updated_at` (`DATETIME`)
- **Purpose:** Persists uploaded CV metadata, raw extracted text, user-edited structured fields, and optional Gemini analysis.

### 4. `career_profiles` (Model: `CareerProfile`)
- **Primary Key:** `id` (`INTEGER`)
- **Foreign Keys:** `user_id` -> `users.id` (`ON DELETE CASCADE`, `UNIQUE`, indexed); `source_cv_id` -> `cv_records.id` (`ON DELETE SET NULL`, nullable)
- **Columns:** `full_name` (`VARCHAR(200)`), `email` (`VARCHAR(255)`), `phone` (`VARCHAR(60)`), `headline` (`VARCHAR(255)`), `location` (`VARCHAR(200)`), `target_role` (`VARCHAR(200)`), `summary` (`TEXT`), `skills` (`JSON`), `education` (`JSON`), `experience` (`JSON`), `projects` (`JSON`), `certifications` (`JSON`), `updated_at` (`DATETIME`)
- **Purpose:** Stores the user's canonical career profile used by the Dashboard, Profile Verification comparison, and Skill Gap Analysis.

### 5. `profile_verifications` (Model: `ProfileVerification`)
- **Primary Key:** `id` (`INTEGER`, indexed)
- **Foreign Key:** `user_id` -> `users.id` (`ON DELETE CASCADE`, indexed)
- **Unique Constraint:** `uq_user_platform` on `(user_id, platform)`
- **Columns:** `platform` (`VARCHAR(30)`), `submitted_url` (`VARCHAR(500)`), `normalized_identifier` (`VARCHAR(255)`), `verification_status` (`VARCHAR(80)`), `status_detail` (`TEXT`), `identity_disclaimer` (`TEXT`), `technical_check` (`JSON`), `public_data` (`JSON`), `cv_comparison` (`JSON`), `user_confirmed` (`BOOLEAN`), `user_confirmation_note` (`TEXT`), `checked_at` (`DATETIME`), `updated_at` (`DATETIME`)
- **Purpose:** Stores up to one verification record per `(user, platform)` (`github`, `linkedin`, `portfolio`), including technical checks, public metadata, and CV overlap.

### 6. `activity_logs` (Model: `ActivityLog`)
- **Primary Key:** `id` (`INTEGER`, indexed)
- **Foreign Key:** `user_id` -> `users.id` (`ON DELETE CASCADE`, indexed)
- **Columns:** `action` (`VARCHAR(120)`), `details` (`TEXT`), `status` (`VARCHAR(40)`), `created_at` (`DATETIME`)
- **Purpose:** Audit trail powering the Dashboard's Recent Activity panel.

## 6.3 Demonstrating Records in DB Browser for SQLite
1. Start the backend (`uvicorn main:app --host 127.0.0.1 --port 8000`) and perform a registration, CV upload, profile edit, and profile check in the UI so `backend/careerlens.db` contains live records.
2. Open **DB Browser for SQLite** -> **Open Database** -> select `F:\CareerLens-AI-main\CareerLens-AI-main\backend\careerlens.db`.
3. Use the **Browse Data** tab to inspect tables, or run these SQL queries in the **Execute SQL** tab:

```sql
-- 1. Registered users (note password_hash is PBKDF2-SHA256, never plaintext)
SELECT id, email, full_name, created_at FROM users;

-- 2. Active authentication sessions (only SHA-256 token_hash is stored)
SELECT id, user_id, substr(token_hash, 1, 16) || '...' AS token_preview, expires_at
FROM auth_tokens;

-- 3. Uploaded CVs with extraction method and OCR flag
SELECT id, user_id, original_filename, file_type, page_count,
       extraction_method, ocr_used, processing_status, created_at
FROM cv_records
ORDER BY created_at DESC;

-- 4. Career profiles joined with user email
SELECT u.email, cp.full_name, cp.target_role, cp.skills, cp.source_cv_id, cp.updated_at
FROM career_profiles cp
JOIN users u ON u.id = cp.user_id;

-- 5. Profile verification results per user and platform
SELECT u.email, pv.platform, pv.submitted_url, pv.verification_status,
       pv.user_confirmed, pv.checked_at
FROM profile_verifications pv
JOIN users u ON u.id = pv.user_id;

-- 6. Recent activity logs
SELECT u.email, al.action, al.details, al.status, al.created_at
FROM activity_logs al
JOIN users u ON u.id = al.user_id
ORDER BY al.created_at DESC
LIMIT 20;
```
