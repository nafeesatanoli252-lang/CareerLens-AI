# CareerLens AI — FYP Supervisor Documentation & Code Audit

This folder contains a strictly code-verified audit and architecture guide for **CareerLens AI — AI-Powered Career Intelligence and Personalized Employability Platform**, prepared for FYP supervision and viva defense.

> **Audit Scope:** Every module, endpoint, library version, database column, extraction rule, and UML diagram in these documents is verified directly against the source code in `backend/` and `frontend/`. No unimplemented features or external NLP/ML libraries are claimed.

## Document Index

1. [**01 — Project Overview, Tech Stack, Frontend & Backend Architecture**](./01_Overview_TechStack_Frontend_Backend.md)
   - **Part 1:** Project Overview, Problem Statement, Users, Objectives, Workflow, Implementation Status Matrix, Scope & Limitations
   - **Part 2:** Exact Technology Stack & Installed Versions
   - **Part 3:** Complete Frontend Explanation (Pages, Components, State, Validation, API Client)
   - **Part 4:** Complete Backend Explanation (Modules, 21 API Endpoints Table, Request–Response Lifecycle)
2. [**02 — CV Extraction, NLP/Rule-Based Parsing & Database Analysis**](./02_NLP_CV_Extraction_and_Database_Analysis.md)
   - **Part 5:** Deep Analysis of CV Extraction, Tesseract OCR Fallback, Regex/Keyword/Rule-Based Parsing vs. NLP/ML, Optional Gemini Role, and Live Code Demo Guide
   - **Part 6:** SQLite & SQLAlchemy ORM Analysis, All 6 Tables, Relationships, User Isolation, and DB Browser for SQLite Demo Queries
3. [**03 — UML Diagrams (Code-Accurate)**](./03_UML_Diagrams.md)
   - **7.1** Class Diagram (SQLAlchemy Models, Pydantic Schemas, Service/Security Functions)
   - **7.2** Entity Relationship Diagram (ERD)
   - **7.3** Use Case Diagram
   - **7.4** Six Sequence Diagrams (Auth, CV Upload/Extraction, CV Review, Profile Verification, Skill Gap Analysis, Logout)
   - **7.5** Activity Diagram

## Quick Implementation Status Summary

| Category | Features |
|---|---|
| **Fully Implemented** | User registration/login/logout with PBKDF2-SHA256 & hashed Bearer tokens; PDF & DOCX validation/extraction; Tesseract OCR fallback for scanned PDFs; deterministic rule-based CV field extraction; CV review/edit & history; SQLite/SQLAlchemy persistence & user isolation; Career Profile CRUD; live GitHub REST API check & CV comparison; LinkedIn URL check & user-assisted confirmation; SSRF-protected Portfolio URL check & metadata comparison; DB-backed Dashboard & Activity Log; Skill Gap Analysis across 5 tracks |
| **Partially Implemented** | LinkedIn verification (honest URL syntax check + user-assisted confirmation only; automated reading requires LinkedIn OAuth); Career Skill Gap tracks (5 fixed roles in `CAREER_SKILL_TRACKS`) |
| **Optional (Config-Dependent)** | Gemini AI narrative CV analysis (`POST /analyze-cv` requires `GEMINI_API_KEY` in `backend/.env`; raises HTTP `503` otherwise); `GITHUB_TOKEN` for higher GitHub API rate limits; `LINKEDIN_CLIENT_ID`/`LINKEDIN_CLIENT_SECRET` placeholders |
| **Not Implemented** | Live job/opportunity recommendations scraping or job board APIs; real-time LinkedIn OAuth 2.0 callback flow; trained ML/NLP models (spaCy/NLTK/BERT); Alembic schema migrations; multi-language non-English CV parsing models |
