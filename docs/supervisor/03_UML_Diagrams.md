# Part 7 — Code-Accurate UML Diagrams

Every class, table, relationship, route, and service call below matches the actual source code in `backend/` and `frontend/`.

---

## 7.1 Class Diagram (Models, Schemas & Services)

```mermaid
classDiagram
    direction TB

    namespace Database_Models {
        class User {
            +int id
            +str email
            +str full_name
            +str password_hash
            +datetime created_at
            +datetime updated_at
        }
        class AuthToken {
            +int id
            +int user_id
            +str token_hash
            +datetime created_at
            +datetime expires_at
        }
        class CVRecord {
            +int id
            +int user_id
            +str original_filename
            +str stored_filename
            +str file_type
            +int file_size
            +int page_count
            +str extraction_method
            +bool ocr_used
            +str processing_status
            +str raw_text
            +dict extracted_data
            +dict ai_analysis
            +datetime created_at
        }
        class CareerProfile {
            +int id
            +int user_id
            +int source_cv_id
            +str full_name
            +str email
            +str phone
            +str headline
            +str location
            +str target_role
            +str summary
            +list skills
            +list education
            +list experience
            +list projects
            +list certifications
        }
        class ProfileVerification {
            +int id
            +int user_id
            +str platform
            +str submitted_url
            +str normalized_identifier
            +str verification_status
            +str status_detail
            +str identity_disclaimer
            +dict technical_check
            +dict public_data
            +dict cv_comparison
            +bool user_confirmed
            +str user_confirmation_note
            +datetime checked_at
        }
        class ActivityLog {
            +int id
            +int user_id
            +str action
            +str details
            +str status
            +datetime created_at
        }
    }

    namespace Pydantic_Schemas {
        class RegisterRequest {
            +str email
            +str full_name
            +str password
            +validate_email()
            +validate_name()
        }
        class LoginRequest {
            +str email
            +str password
            +normalize_email()
        }
        class ExtractedCVDataUpdate {
            +str full_name
            +str email
            +str phone
            +str summary
            +list~str~ skills
            +list~str~ education
            +list~str~ experience
            +list~str~ projects
            +list~str~ certifications
            +bool sync_to_profile
        }
        class CareerProfileUpdate {
            +str full_name
            +str headline
            +str location
            +str target_role
            +list~str~ skills
            +list~str~ education
            +list~str~ experience
        }
        class GitHubVerifyRequest {
            +str url_or_username
        }
        class LinkedInConfirmRequest {
            +str url
            +bool confirmed
            +str confirmation_note
        }
        class PortfolioVerifyRequest {
            +str url
        }
    }

    namespace Backend_Services_and_Security {
        class CVProcessorService {
            <<module cv_processor.py>>
            +extract_cv_text(filename, contents) dict
            +extract_structured_cv_data(raw_text) dict
            -_extract_pdf_text(contents) dict
            -_extract_docx_text(contents) dict
            -_split_sections(raw_text) dict
            -_extract_skills(raw_text, skill_lines) list
        }
        class ProfileVerifierService {
            <<module profile_verifier.py>>
            +parse_github_username(submitted_input) tuple
            +verify_github_profile(submitted_input, cv_data) dict
            +validate_linkedin_url(submitted_url) tuple
            +verify_linkedin_profile(submitted_url, cv_data) dict
            +verify_portfolio_url(submitted_url, cv_data) dict
            -_compare_with_cv(...) dict
        }
        class SecurityModule {
            <<module security.py>>
            +hash_password(password) str
            +verify_password(password, stored_hash) bool
            +create_user_token(db, user) str
            +get_current_user(credentials, db) User
            +validate_public_url(raw_url, resolve_dns) str
            +safe_http_get(url) tuple
        }
    }

    User "1" --> "0..*" AuthToken : owns
    User "1" --> "0..*" CVRecord : uploads
    User "1" --> "0..1" CareerProfile : has
    User "1" --> "0..*" ProfileVerification : submits
    User "1" --> "0..*" ActivityLog : records
    CareerProfile "0..1" --> "0..1" CVRecord : source_cv_id
    ProfileVerifierService ..> SecurityModule : uses SSRF checks
    CVProcessorService ..> CVRecord : populates
    ProfileVerifierService ..> ProfileVerification : populates
    SecurityModule ..> AuthToken : issues and validates
```

---

## 7.2 Entity Relationship Diagram (ERD)

```mermaid
erDiagram
    USERS {
        int id PK
        varchar email UK
        varchar full_name
        varchar password_hash
        datetime created_at
        datetime updated_at
    }
    AUTH_TOKENS {
        int id PK
        int user_id FK
        varchar token_hash UK
        datetime created_at
        datetime expires_at
    }
    CV_RECORDS {
        int id PK
        int user_id FK
        varchar original_filename
        varchar stored_filename
        varchar file_type
        int file_size
        int page_count
        varchar extraction_method
        boolean ocr_used
        varchar processing_status
        text raw_text
        json extracted_data
        json ai_analysis
        datetime created_at
        datetime updated_at
    }
    CAREER_PROFILES {
        int id PK
        int user_id FK
        int source_cv_id FK
        varchar full_name
        varchar email
        varchar phone
        varchar headline
        varchar location
        varchar target_role
        text summary
        json skills
        json education
        json experience
        json projects
        json certifications
        datetime updated_at
    }
    PROFILE_VERIFICATIONS {
        int id PK
        int user_id FK
        varchar platform
        varchar submitted_url
        varchar normalized_identifier
        varchar verification_status
        text status_detail
        text identity_disclaimer
        json technical_check
        json public_data
        json cv_comparison
        boolean user_confirmed
        text user_confirmation_note
        datetime checked_at
        datetime updated_at
    }
    ACTIVITY_LOGS {
        int id PK
        int user_id FK
        varchar action
        text details
        varchar status
        datetime created_at
    }

    USERS ||--o{ AUTH_TOKENS : "has sessions"
    USERS ||--o{ CV_RECORDS : "uploads"
    USERS ||--|| CAREER_PROFILES : "owns one"
    USERS ||--o{ PROFILE_VERIFICATIONS : "verifies (unique user_id+platform)"
    USERS ||--o{ ACTIVITY_LOGS : "generates"
    CV_RECORDS |o--o{ CAREER_PROFILES : "source_cv_id (SET NULL)"
```

---

## 7.3 Use Case Diagram

```mermaid
flowchart LR
    Candidate["Candidate / User"]
    GitHubAPI["GitHub REST API"]
    PortfolioSite["Public Portfolio Website"]
    GeminiAPI["Google Gemini API (Optional)"]

    subgraph CareerLens_System["CareerLens AI System"]
        UC_Reg["Register Account"]
        UC_Login["Sign In and Sign Out"]
        UC_Dash["View Live Dashboard and Activity"]
        UC_Upload["Upload CV (PDF or DOCX with OCR Fallback)"]
        UC_Review["Review, Edit, and Delete Extracted CV Data"]
        UC_AI["Run Optional AI CV Review"]
        UC_Prof["Manage Career Profile"]
        UC_GH["Verify GitHub Profile"]
        UC_LI["Validate LinkedIn URL and User Confirmation"]
        UC_PF["Verify Portfolio URL (SSRF-Safe)"]
        UC_Gap["Run Skill Gap Analysis"]
    end

    Candidate --> UC_Reg
    Candidate --> UC_Login
    Candidate --> UC_Dash
    Candidate --> UC_Upload
    Candidate --> UC_Review
    Candidate --> UC_AI
    Candidate --> UC_Prof
    Candidate --> UC_GH
    Candidate --> UC_LI
    Candidate --> UC_PF
    Candidate --> UC_Gap

    UC_GH -.-> GitHubAPI
    UC_PF -.-> PortfolioSite
    UC_AI -.-> GeminiAPI
```

---

## 7.4 Sequence Diagrams

### 1. User Registration and Login

```mermaid
sequenceDiagram
    actor User
    participant UI as AuthPage.jsx
    participant API as FastAPI main.py
    participant Sec as security.py
    participant DB as SQLite careerlens.db

    User->>UI: Enter email, name, password and submit
    UI->>UI: Client validation (email, name >= 2, password >= 8)
    alt Create Account
        UI->>API: POST /auth/register
        API->>DB: SELECT User WHERE email = payload.email
        alt Email exists
            DB-->>API: Existing User
            API-->>UI: HTTP 409 Conflict
        else New email
            API->>Sec: hash_password(password)
            Sec-->>API: PBKDF2-SHA256 hash
            API->>DB: INSERT User + CareerProfile + ActivityLog
            API->>Sec: create_user_token(db, user)
            Sec->>DB: INSERT AuthToken (SHA-256 hash)
            API-->>UI: HTTP 201 {token, user}
        end
    else Sign In
        UI->>API: POST /auth/login
        API->>DB: SELECT User WHERE email = payload.email
        API->>Sec: verify_password(password, user.password_hash)
        alt Valid credentials
            API->>Sec: create_user_token(db, user)
            Sec->>DB: INSERT AuthToken
            API->>DB: INSERT ActivityLog (Signed In)
            API-->>UI: HTTP 200 {token, user}
        else Invalid credentials
            API-->>UI: HTTP 401 Unauthorized
        end
    end
    UI->>UI: setStoredToken(token) in localStorage
    UI-->>User: Render DashboardPage
```

### 2. CV Upload and Extraction

```mermaid
sequenceDiagram
    actor User
    participant UI as CVPage.jsx
    participant API as FastAPI main.py
    participant CV as cv_processor.py
    participant OCR as pypdfium2 + Tesseract
    participant Disk as uploads/user_id/
    participant DB as SQLite careerlens.db

    User->>UI: Select PDF or DOCX and click Upload & Extract CV
    UI->>UI: Validate extension, >0 bytes, <=5 MB
    UI->>API: POST /upload-cv (FormData + Bearer token)
    API->>CV: extract_cv_text(original_name, contents)
    alt PDF file
        CV->>CV: Check %PDF- header and reader.is_encrypted
        CV->>CV: pypdf extracts text across pages
        alt Extracted text < 20 non-whitespace chars
            CV->>OCR: Render pages via pypdfium2 and run pytesseract
            OCR-->>CV: OCR text (extraction_method = pdf_ocr)
        end
    else DOCX file
        CV->>CV: Verify PK header + word/document.xml via zipfile
        CV->>CV: python-docx extracts paragraphs and tables
    end
    alt CVProcessingError raised
        API->>DB: INSERT ActivityLog (CV Upload Failed)
        API-->>UI: HTTP 400 detail
    else Extraction succeeded
        CV-->>API: raw_text, page_count, extraction_method, ocr_used
        API->>CV: extract_structured_cv_data(raw_text)
        CV-->>API: structured dict (name, email, phone, skills, etc.)
        API->>Disk: Write UUID file bytes
        API->>DB: INSERT CVRecord + sync CareerProfile + INSERT ActivityLog
        API-->>UI: HTTP 201 {cv, extracted_text, extracted_data}
        UI-->>User: Display raw text and editable review form
    end
```

### 3. CV Review / Update

```mermaid
sequenceDiagram
    actor User
    participant UI as CVPage.jsx
    participant API as FastAPI main.py
    participant DB as SQLite careerlens.db

    User->>UI: Edit name, skills, education, experience, projects, certifications
    User->>UI: Click Save Reviewed Details
    UI->>API: PUT /cvs/{cv_id}/extracted (JSON + Bearer token)
    API->>DB: SELECT CVRecord WHERE id = cv_id AND user_id = current_user.id
    alt Not found or belongs to another user
        API-->>UI: HTTP 404 CV record not found
    else Owned by current_user
        API->>API: Strip & deduplicate list fields (_clean_str_list)
        API->>DB: UPDATE cv_records.extracted_data
        opt sync_to_profile == true
            API->>DB: UPDATE career_profiles fields + source_cv_id
        end
        API->>DB: INSERT ActivityLog (CV Data Reviewed)
        API-->>UI: HTTP 200 {message, cv}
        UI-->>User: Show success alert with synced profile confirmation
    end
```

### 4. Professional Profile Verification (GitHub, LinkedIn, Portfolio)

```mermaid
sequenceDiagram
    actor User
    participant UI as VerificationPage.jsx
    participant API as FastAPI main.py
    participant PV as profile_verifier.py
    participant Sec as security.py
    participant Ext as GitHub API / Portfolio Site
    participant DB as SQLite careerlens.db

    alt GitHub Verification
        User->>UI: Submit GitHub URL or username
        UI->>API: POST /profiles/verify/github
        API->>PV: verify_github_profile(input, cv_data)
        PV->>Ext: GET api.github.com/users/{username} and /repos
        Ext-->>PV: HTTP 200 / 404 / 403 / timeout
        PV->>PV: _compare_with_cv(name, languages, repos)
        API->>DB: Upsert ProfileVerification + INSERT ActivityLog
        API-->>UI: HTTP 200 {verification}
    else LinkedIn Validation and Confirmation
        User->>UI: Submit LinkedIn URL
        UI->>API: POST /profiles/verify/linkedin
        API->>PV: verify_linkedin_profile(url, cv_data, user_confirmed=False)
        PV->>PV: Validate linkedin.com/in/... format (no scraping)
        API->>DB: Upsert ProfileVerification (User Confirmation Required)
        API-->>UI: HTTP 200 {verification}
        User->>UI: Check confirmation box and click Save Confirmation
        UI->>API: POST /profiles/linkedin/confirm
        API->>DB: Update user_confirmed=True, status="URL Valid"
        API-->>UI: HTTP 200 {verification}
    else Portfolio Verification
        User->>UI: Submit Portfolio URL
        UI->>API: POST /profiles/verify/portfolio
        API->>PV: verify_portfolio_url(url, cv_data)
        PV->>Sec: validate_public_url(url) & safe_http_get(url)
        alt Private/Loopback IP or invalid scheme
            Sec-->>API: UnsafeURLError
            API-->>UI: HTTP 400 blocked SSRF error
        else Public URL
            Sec->>Ext: HTTP GET (follow_redirects=False, <=3 hops, 8s timeout)
            Ext-->>PV: HTML response
            PV->>PV: Parse BeautifulSoup metadata + _compare_with_cv()
            API->>DB: Upsert ProfileVerification + INSERT ActivityLog
            API-->>UI: HTTP 200 {verification}
        end
    end
```

### 5. Skill Gap Analysis

```mermaid
sequenceDiagram
    actor User
    participant UI as SkillGapPage.jsx
    participant API as FastAPI main.py
    participant DB as SQLite careerlens.db

    User->>UI: Open Skill Gap Analysis or select career track
    UI->>API: GET /skills/gap?career=Python+Developer (Bearer token)
    API->>DB: SELECT CareerProfile WHERE user_id = current_user.id
    DB-->>API: CareerProfile (skills list)
    API->>API: Compare profile.skills against CAREER_SKILL_TRACKS[selected_career]
    API->>API: Compute matched_skills, missing_skills, readiness_percent
    API-->>UI: HTTP 200 {career, profile_skills, matched_skills, missing_skills, readiness_percent}
    UI-->>User: Render readiness bar, matched chips, and skills to develop
```

### 6. Logout

```mermaid
sequenceDiagram
    actor User
    participant UI as Layout.jsx / App.jsx
    participant API as FastAPI main.py
    participant DB as SQLite careerlens.db

    User->>UI: Click Sign Out
    UI->>API: POST /auth/logout (Bearer token)
    API->>DB: SELECT AuthToken WHERE token_hash = sha256(token)
    API->>DB: DELETE AuthToken row
    API-->>UI: HTTP 200 {message: "Logged out successfully."}
    UI->>UI: setStoredToken("") & setUser(null)
    UI-->>User: Redirect to AuthPage
```

---

## 7.5 Activity Diagram (CV Processing & Profile Verification Workflow)

```mermaid
flowchart TD
    Start(["User Authenticates (Register / Login)"]) --> LoadDash["Load Live Dashboard (GET /dashboard)"]
    LoadDash --> Choice{"Select Module"}

    Choice -->|Upload CV| SelectFile["Select PDF or DOCX (<= 5 MB)"]
    SelectFile --> ValidateFile{"Valid Ext, Size, Magic Bytes & Unencrypted?"}
    ValidateFile -->|No| ShowErr["Log Failure & Return HTTP 400 Error"]
    ShowErr --> SelectFile
    ValidateFile -->|Yes| CheckType{"File Type?"}
    CheckType -->|DOCX| DocxExt["Extract Paragraphs & Tables (python-docx)"]
    CheckType -->|PDF| PdfExt["Extract Text Layer (pypdf)"]
    PdfExt --> HasText{"Text >= 20 non-whitespace chars?"}
    HasText -->|Yes| ParseCV["Run extract_structured_cv_data (Regex + Rules)"]
    HasText -->|No| CheckTess{"Tesseract Available?"}
    CheckTess -->|No| ShowErr
    CheckTess -->|Yes| RunOCR["Render Pages (pypdfium2) & OCR (pytesseract)"]
    RunOCR --> OCRTextOk{"OCR Text Non-Empty?"}
    OCRTextOk -->|No| ShowErr
    OCRTextOk -->|Yes| ParseCV
    DocxExt --> ParseCV
    ParseCV --> SaveCV["Save File + CVRecord + Sync CareerProfile"]
    SaveCV --> ReviewCV["User Reviews/Edits Extracted Fields (PUT /cvs/id/extracted)"]

    Choice -->|Verify Profiles| ChoosePlatform{"Platform?"}
    ChoosePlatform -->|GitHub| GHCall["Call GitHub REST API & Compare with CV"]
    ChoosePlatform -->|LinkedIn| LICheck["Validate URL + Require User Confirmation"]
    ChoosePlatform -->|Portfolio| SSRFCheck{"Passes SSRF & DNS Public IP Check?"}
    SSRFCheck -->|No| BlockURL["Reject Unsafe URL (HTTP 400)"]
    SSRFCheck -->|Yes| FetchSite["Safe HTTP GET + BeautifulSoup Metadata + CV Compare"]
    GHCall --> SaveVer["Save ProfileVerification + ActivityLog"]
    LICheck --> SaveVer
    FetchSite --> SaveVer

    Choice -->|Skill Gap| GapCalc["Compare DB Skills vs Target Career Track"]
    ReviewCV --> EndState(["Dashboard & Profile Updated Persistently"])
    SaveVer --> EndState
    GapCalc --> EndState
```
