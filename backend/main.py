from __future__ import annotations

import json
import uuid
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, File, Form, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from google import genai
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from config import (
    FRONTEND_ORIGINS,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    UPLOAD_DIR,
    resolve_tesseract_cmd,
)
from database import get_db, init_db
from models import ActivityLog, AuthToken, CVRecord, CareerProfile, ProfileVerification, User
from schemas import (
    AuthResponse,
    CVAnalyzeRequest,
    CareerProfileUpdate,
    ExtractedCVDataUpdate,
    GitHubVerifyRequest,
    LinkedInConfirmRequest,
    LinkedInVerifyRequest,
    LoginRequest,
    PortfolioVerifyRequest,
    RegisterRequest,
    UserResponse,
)
from security import (
    UnsafeURLError,
    bearer_scheme,
    create_user_token,
    get_current_user,
    hash_password,
    hash_token,
    verify_password,
)
from services.cv_processor import (
    CVProcessingError,
    extract_cv_text,
    extract_structured_cv_data,
)
from services.profile_verifier import (
    verify_github_profile,
    verify_linkedin_profile,
    verify_portfolio_url,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="CareerLens AI",
    description="AI-Powered Career Intelligence and Personalized Employability Platform",
    version="1.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

CAREER_SKILL_TRACKS: dict[str, list[str]] = {
    "Flutter Developer": [
        "Flutter",
        "Dart",
        "Firebase Firestore",
        "REST APIs",
        "State Management",
        "App Testing",
        "Git",
        "GitHub",
    ],
    "Frontend Developer": [
        "HTML",
        "CSS",
        "JavaScript",
        "TypeScript",
        "React",
        "REST APIs",
        "Git",
        "GitHub",
    ],
    "Python Developer": [
        "Python",
        "FastAPI",
        "Django",
        "REST APIs",
        "SQL",
        "Pytest",
        "Git",
        "GitHub",
    ],
    "Full Stack Developer": [
        "HTML",
        "CSS",
        "JavaScript",
        "React",
        "Python",
        "Node.js",
        "REST APIs",
        "SQL",
        "Docker",
        "Git",
    ],
    "AI / ML Engineer": [
        "Python",
        "Machine Learning",
        "NLP",
        "PyTorch",
        "TensorFlow",
        "Pandas",
        "NumPy",
        "SQL",
        "Git",
    ],
}


def _log_activity(db: Session, user_id: int, action: str, details: str, status_str: str = "success") -> None:
    db.add(ActivityLog(user_id=user_id, action=action, details=details, status=status_str))
    db.commit()


def _clean_str_list(items: list[str]) -> list[str]:
    result: list[str] = []
    seen: set[str] = set()
    for item in items:
        cleaned = str(item).strip()
        if cleaned and cleaned.lower() not in seen:
            seen.add(cleaned.lower())
            result.append(cleaned)
    return result


def _get_or_create_profile(db: Session, user: User) -> CareerProfile:
    profile = db.scalar(select(CareerProfile).where(CareerProfile.user_id == user.id))
    if not profile:
        profile = CareerProfile(
            user_id=user.id,
            full_name=user.full_name,
            email=user.email,
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _profile_to_dict(profile: CareerProfile) -> dict[str, Any]:
    return {
        "user_id": profile.user_id,
        "source_cv_id": profile.source_cv_id,
        "full_name": profile.full_name or "",
        "email": profile.email or "",
        "phone": profile.phone or "",
        "headline": profile.headline or "",
        "location": profile.location or "",
        "target_role": profile.target_role or "",
        "summary": profile.summary or "",
        "skills": profile.skills or [],
        "education": profile.education or [],
        "experience": profile.experience or [],
        "projects": profile.projects or [],
        "certifications": profile.certifications or [],
        "updated_at": profile.updated_at.isoformat() if profile.updated_at else None,
    }


def _cv_to_dict(cv: CVRecord, include_raw_text: bool = True) -> dict[str, Any]:
    payload = {
        "id": cv.id,
        "original_filename": cv.original_filename,
        "file_type": cv.file_type,
        "file_size": cv.file_size,
        "page_count": cv.page_count,
        "extraction_method": cv.extraction_method,
        "ocr_used": cv.ocr_used,
        "processing_status": cv.processing_status,
        "extracted_data": cv.extracted_data or {},
        "ai_analysis": cv.ai_analysis,
        "created_at": cv.created_at.isoformat() if cv.created_at else None,
        "updated_at": cv.updated_at.isoformat() if cv.updated_at else None,
    }
    if include_raw_text:
        payload["extracted_text"] = (cv.raw_text or "")[:12000]
    return payload


def _verification_to_dict(ver: ProfileVerification) -> dict[str, Any]:
    return {
        "id": ver.id,
        "platform": ver.platform,
        "submitted_url": ver.submitted_url,
        "normalized_identifier": ver.normalized_identifier,
        "verification_status": ver.verification_status,
        "status_detail": ver.status_detail,
        "identity_disclaimer": ver.identity_disclaimer,
        "technical_check": ver.technical_check or {},
        "public_data": ver.public_data or {},
        "cv_comparison": ver.cv_comparison or {},
        "user_confirmed": ver.user_confirmed,
        "user_confirmation_note": ver.user_confirmation_note or "",
        "checked_at": ver.checked_at.isoformat() if ver.checked_at else None,
        "updated_at": ver.updated_at.isoformat() if ver.updated_at else None,
    }


def _compute_profile_completion(
    profile: CareerProfile,
    has_cv: bool,
    verifications: list[ProfileVerification],
) -> int:
    checks = [
        bool((profile.full_name or "").strip()),
        bool((profile.email or "").strip()),
        bool((profile.phone or "").strip()),
        bool((profile.headline or "").strip() or (profile.summary or "").strip()),
        bool(profile.skills),
        bool(profile.education),
        bool(profile.experience or profile.projects),
        has_cv,
        bool(verifications),
    ]
    return round((sum(checks) / len(checks)) * 100)


def _upsert_verification(
    db: Session,
    user_id: int,
    result: dict[str, Any],
) -> ProfileVerification:
    ver = db.scalar(
        select(ProfileVerification).where(
            ProfileVerification.user_id == user_id,
            ProfileVerification.platform == result["platform"],
        )
    )
    if not ver:
        ver = ProfileVerification(user_id=user_id, platform=result["platform"])
        db.add(ver)

    ver.submitted_url = result["submitted_url"]
    ver.normalized_identifier = result.get("normalized_identifier", "")
    ver.verification_status = result["verification_status"]
    ver.status_detail = result.get("status_detail", "")
    ver.identity_disclaimer = result.get("identity_disclaimer", "")
    ver.technical_check = result.get("technical_check", {})
    ver.public_data = result.get("public_data", {})
    ver.cv_comparison = result.get("cv_comparison", {})
    if "user_confirmed" in result:
        ver.user_confirmed = bool(result["user_confirmed"])
    if "user_confirmation_note" in result:
        ver.user_confirmation_note = result["user_confirmation_note"]

    from models import utcnow

    ver.checked_at = utcnow()
    db.commit()
    db.refresh(ver)
    return ver


@app.get("/")
def home():
    return {"message": "Welcome to CareerLens AI Backend!", "status": "Running", "version": "1.1.0"}


@app.get("/health")
def health_check():
    return {
        "status": "Healthy",
        "ocr_available": resolve_tesseract_cmd() is not None,
        "gemini_configured": bool(GEMINI_API_KEY),
    }


# -------------------- Authentication --------------------


@app.post("/auth/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    existing = db.scalar(select(User).where(User.email == payload.email))
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        email=payload.email,
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    _get_or_create_profile(db, user)
    token = create_user_token(db, user)
    _log_activity(db, user.id, "Account Created", f"Registered account for {user.email}")

    return AuthResponse(
        token=token,
        user=UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            created_at=user.created_at,
        ),
    )


@app.post("/auth/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == payload.email))
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )

    _get_or_create_profile(db, user)
    token = create_user_token(db, user)
    _log_activity(db, user.id, "Signed In", "Authenticated session started")

    return AuthResponse(
        token=token,
        user=UserResponse(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            created_at=user.created_at,
        ),
    )


@app.post("/auth/logout")
def logout(
    credentials=Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if credentials and credentials.credentials:
        token_row = db.scalar(
            select(AuthToken).where(AuthToken.token_hash == hash_token(credentials.credentials))
        )
        if token_row and token_row.user_id == current_user.id:
            db.delete(token_row)
            db.commit()
    return {"message": "Logged out successfully."}


@app.get("/auth/me", response_model=UserResponse)
def me(current_user: User = Depends(get_current_user)):
    return UserResponse(
        id=current_user.id,
        email=current_user.email,
        full_name=current_user.full_name,
        created_at=current_user.created_at,
    )


# -------------------- Dashboard --------------------


@app.get("/dashboard")
def get_dashboard(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    cvs = db.scalars(
        select(CVRecord)
        .where(CVRecord.user_id == current_user.id)
        .order_by(desc(CVRecord.created_at))
    ).all()
    verifications = db.scalars(
        select(ProfileVerification)
        .where(ProfileVerification.user_id == current_user.id)
        .order_by(ProfileVerification.platform)
    ).all()
    activities = db.scalars(
        select(ActivityLog)
        .where(ActivityLog.user_id == current_user.id)
        .order_by(desc(ActivityLog.created_at))
        .limit(10)
    ).all()

    latest_cv = cvs[0] if cvs else None
    completion = _compute_profile_completion(profile, bool(latest_cv), verifications)

    return {
        "user": {
            "id": current_user.id,
            "email": current_user.email,
            "full_name": current_user.full_name,
        },
        "cv_summary": (
            {
                "id": latest_cv.id,
                "original_filename": latest_cv.original_filename,
                "file_type": latest_cv.file_type,
                "file_size": latest_cv.file_size,
                "page_count": latest_cv.page_count,
                "extraction_method": latest_cv.extraction_method,
                "ocr_used": latest_cv.ocr_used,
                "processing_status": latest_cv.processing_status,
                "created_at": latest_cv.created_at.isoformat() if latest_cv.created_at else None,
                "total_cvs": len(cvs),
            }
            if latest_cv
            else None
        ),
        "career_profile": _profile_to_dict(profile),
        "stats": {
            "cv_uploaded": bool(latest_cv),
            "total_cvs": len(cvs),
            "skills_identified": len(profile.skills or []),
            "education_count": len(profile.education or []),
            "experience_count": len(profile.experience or []),
            "projects_count": len(profile.projects or []),
            "certifications_count": len(profile.certifications or []),
            "verifications_submitted": len(verifications),
            "profile_completion": completion,
        },
        "verifications": [_verification_to_dict(v) for v in verifications],
        "recent_activity": [
            {
                "id": act.id,
                "action": act.action,
                "details": act.details,
                "status": act.status,
                "created_at": act.created_at.isoformat() if act.created_at else None,
            }
            for act in activities
        ],
    }


# -------------------- CV Upload, Extraction & Review --------------------


@app.post("/upload-cv", status_code=status.HTTP_201_CREATED)
async def upload_cv(
    file: UploadFile = File(...),
    apply_to_profile: bool = Form(True),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contents = await file.read()
    original_name = Path(file.filename or "").name

    try:
        extraction = extract_cv_text(original_name, contents)
    except CVProcessingError as exc:
        _log_activity(
            db,
            current_user.id,
            "CV Upload Failed",
            f"{original_name or 'unnamed'}: {exc}",
            status_str="error",
        )
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    structured = extract_structured_cv_data(extraction["raw_text"])

    user_upload_dir = UPLOAD_DIR / f"user_{current_user.id}"
    user_upload_dir.mkdir(parents=True, exist_ok=True)
    stored_filename = f"{uuid.uuid4().hex}.{extraction['file_type']}"
    file_path = user_upload_dir / stored_filename
    file_path.write_bytes(contents)

    cv_record = CVRecord(
        user_id=current_user.id,
        original_filename=original_name,
        stored_filename=f"user_{current_user.id}/{stored_filename}",
        file_type=extraction["file_type"],
        file_size=len(contents),
        page_count=extraction["page_count"],
        extraction_method=extraction["extraction_method"],
        ocr_used=extraction["ocr_used"],
        processing_status="processed",
        raw_text=extraction["raw_text"],
        extracted_data=structured,
    )
    db.add(cv_record)
    db.commit()
    db.refresh(cv_record)

    if apply_to_profile:
        profile = _get_or_create_profile(db, current_user)
        profile.source_cv_id = cv_record.id
        if structured.get("full_name"):
            profile.full_name = structured["full_name"]
        if structured.get("email"):
            profile.email = structured["email"]
        if structured.get("phone"):
            profile.phone = structured["phone"]
        if structured.get("summary"):
            profile.summary = structured["summary"]
        if structured.get("skills"):
            profile.skills = structured["skills"]
        if structured.get("education"):
            profile.education = structured["education"]
        if structured.get("experience"):
            profile.experience = structured["experience"]
        if structured.get("projects"):
            profile.projects = structured["projects"]
        if structured.get("certifications"):
            profile.certifications = structured["certifications"]
        db.commit()

    _log_activity(
        db,
        current_user.id,
        "CV Processed",
        f"Uploaded {original_name} ({extraction['file_type'].upper()}, method={extraction['extraction_method']})",
    )

    return {
        "message": "CV uploaded, extracted, and saved successfully.",
        "cv": _cv_to_dict(cv_record, include_raw_text=True),
        # Compatibility convenience fields
        "filename": cv_record.original_filename,
        "pages": cv_record.page_count,
        "extraction_method": cv_record.extraction_method,
        "ocr_used": cv_record.ocr_used,
        "extracted_text": (cv_record.raw_text or "")[:12000],
        "extracted_data": structured,
    }


@app.get("/cvs")
def list_cvs(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(CVRecord)
        .where(CVRecord.user_id == current_user.id)
        .order_by(desc(CVRecord.created_at))
    ).all()
    return {"cvs": [_cv_to_dict(cv, include_raw_text=False) for cv in rows]}


@app.get("/cvs/{cv_id}")
def get_cv(
    cv_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.scalar(
        select(CVRecord).where(CVRecord.id == cv_id, CVRecord.user_id == current_user.id)
    )
    if not cv:
        raise HTTPException(status_code=404, detail="CV record not found.")
    return {"cv": _cv_to_dict(cv, include_raw_text=True)}


@app.put("/cvs/{cv_id}/extracted")
def update_cv_extracted_data(
    cv_id: int,
    payload: ExtractedCVDataUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.scalar(
        select(CVRecord).where(CVRecord.id == cv_id, CVRecord.user_id == current_user.id)
    )
    if not cv:
        raise HTTPException(status_code=404, detail="CV record not found.")

    updated_data = {
        **(cv.extracted_data or {}),
        "full_name": payload.full_name.strip(),
        "email": payload.email.strip(),
        "phone": payload.phone.strip(),
        "summary": payload.summary.strip(),
        "skills": _clean_str_list(payload.skills),
        "education": _clean_str_list(payload.education),
        "experience": _clean_str_list(payload.experience),
        "projects": _clean_str_list(payload.projects),
        "certifications": _clean_str_list(payload.certifications),
    }
    cv.extracted_data = updated_data
    db.commit()
    db.refresh(cv)

    if payload.sync_to_profile:
        profile = _get_or_create_profile(db, current_user)
        profile.source_cv_id = cv.id
        profile.full_name = updated_data["full_name"]
        profile.email = updated_data["email"]
        profile.phone = updated_data["phone"]
        profile.summary = updated_data["summary"]
        profile.skills = updated_data["skills"]
        profile.education = updated_data["education"]
        profile.experience = updated_data["experience"]
        profile.projects = updated_data["projects"]
        profile.certifications = updated_data["certifications"]
        db.commit()

    _log_activity(
        db,
        current_user.id,
        "CV Data Reviewed",
        f"Updated extracted details for {cv.original_filename}",
    )

    return {"message": "Extracted CV details saved.", "cv": _cv_to_dict(cv, include_raw_text=True)}


@app.delete("/cvs/{cv_id}")
def delete_cv(
    cv_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cv = db.scalar(
        select(CVRecord).where(CVRecord.id == cv_id, CVRecord.user_id == current_user.id)
    )
    if not cv:
        raise HTTPException(status_code=404, detail="CV record not found.")

    stored_path = (UPLOAD_DIR / cv.stored_filename).resolve()
    if stored_path.is_file() and UPLOAD_DIR.resolve() in stored_path.parents:
        stored_path.unlink(missing_ok=True)

    filename = cv.original_filename
    db.delete(cv)
    db.commit()
    _log_activity(db, current_user.id, "CV Deleted", f"Removed {filename}")
    return {"message": "CV record deleted."}


@app.post("/analyze-cv")
def analyze_cv(
    data: CVAnalyzeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not GEMINI_API_KEY:
        raise HTTPException(
            status_code=503,
            detail="GEMINI_API_KEY is not configured in backend/.env. Structured local extraction is active, while Gemini AI career advice requires an API key.",
        )

    if not data.extracted_text.strip():
        raise HTTPException(status_code=400, detail="CV text cannot be empty.")

    cv_record: CVRecord | None = None
    if data.cv_id is not None:
        cv_record = db.scalar(
            select(CVRecord).where(
                CVRecord.id == data.cv_id,
                CVRecord.user_id == current_user.id,
            )
        )
        if not cv_record:
            raise HTTPException(status_code=404, detail="CV record not found.")

    client = genai.Client(api_key=GEMINI_API_KEY)
    prompt = f"""
    You are a professional AI career advisor.

    Analyze the following CV carefully.

    Return the result in valid JSON format with these exact fields:

    {{
        "professional_summary": "Short professional summary",
        "technical_skills": ["Skill 1", "Skill 2"],
        "soft_skills": ["Skill 1", "Skill 2"],
        "education": ["Education details"],
        "experience": ["Work experience details"],
        "strengths": ["Strength 1", "Strength 2"],
        "weaknesses": ["Area to improve"],
        "career_paths": ["Career 1", "Career 2"],
        "suggestions": ["Suggestion 1", "Suggestion 2"]
    }}

    Important instructions:
    - Extract technical skills only from the CV.
    - Extract soft skills only when supported by the CV.
    - Do not invent qualifications, skills, or experience.
    - If information is missing, return an empty list.
    - Keep all lists as JSON arrays of strings.
    - Give practical and beginner-friendly suggestions.

    CV TEXT:
    {data.extracted_text[:12000]}
    """

    try:
        response = client.models.generate_content(
            model=GEMINI_MODEL,
            contents=prompt,
            config={"response_mime_type": "application/json"},
        )
        result = json.loads(response.text)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Gemini analysis failed: {exc}") from exc

    existing_skills = result.get("technical_skills", []) + result.get("soft_skills", [])
    analysis = (
        f"PROFESSIONAL SUMMARY\n{result.get('professional_summary', 'Not available')}\n\n"
        f"TECHNICAL SKILLS\n{', '.join(result.get('technical_skills', [])) or 'Not identified'}\n\n"
        f"SOFT SKILLS\n{', '.join(result.get('soft_skills', [])) or 'Not identified'}\n\n"
        f"EDUCATION\n{chr(10).join(result.get('education', [])) or 'Not identified'}\n\n"
        f"WORK EXPERIENCE\n{chr(10).join(result.get('experience', [])) or 'Not identified'}\n\n"
        f"STRENGTHS\n{chr(10).join(result.get('strengths', [])) or 'Not identified'}\n\n"
        f"WEAKNESSES AND AREAS TO IMPROVE\n{chr(10).join(result.get('weaknesses', [])) or 'Not identified'}\n\n"
        f"RECOMMENDED CAREER PATHS\n{chr(10).join(result.get('career_paths', [])) or 'Not identified'}\n\n"
        f"CV IMPROVEMENT SUGGESTIONS\n{chr(10).join(result.get('suggestions', [])) or 'Not available'}"
    )

    payload = {
        "message": "CV analyzed successfully!",
        "analysis": analysis,
        "professional_summary": result.get("professional_summary", ""),
        "technical_skills": result.get("technical_skills", []),
        "soft_skills": result.get("soft_skills", []),
        "existing_skills": existing_skills,
        "education": result.get("education", []),
        "experience": result.get("experience", []),
        "strengths": result.get("strengths", []),
        "weaknesses": result.get("weaknesses", []),
        "career_paths": result.get("career_paths", []),
        "suggestions": result.get("suggestions", []),
    }

    if cv_record:
        cv_record.ai_analysis = payload
        db.commit()

    _log_activity(db, current_user.id, "AI CV Analysis", "Generated Gemini career analysis")
    return payload


# -------------------- Career Profile --------------------


@app.get("/profile")
def get_career_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    return {"profile": _profile_to_dict(profile)}


@app.put("/profile")
def update_career_profile(
    payload: CareerProfileUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    profile.full_name = payload.full_name.strip()
    profile.email = payload.email.strip()
    profile.phone = payload.phone.strip()
    profile.headline = payload.headline.strip()
    profile.location = payload.location.strip()
    profile.target_role = payload.target_role.strip()
    profile.summary = payload.summary.strip()
    profile.skills = _clean_str_list(payload.skills)
    profile.education = _clean_str_list(payload.education)
    profile.experience = _clean_str_list(payload.experience)
    profile.projects = _clean_str_list(payload.projects)
    profile.certifications = _clean_str_list(payload.certifications)

    if profile.full_name:
        current_user.full_name = profile.full_name

    db.commit()
    db.refresh(profile)
    _log_activity(db, current_user.id, "Career Profile Updated", "Saved career profile changes")
    return {"message": "Career profile updated successfully.", "profile": _profile_to_dict(profile)}


# -------------------- Professional Profile Verification --------------------


@app.get("/profiles/verifications")
def list_verifications(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(ProfileVerification)
        .where(ProfileVerification.user_id == current_user.id)
        .order_by(ProfileVerification.platform)
    ).all()
    return {"verifications": [_verification_to_dict(v) for v in rows]}


@app.post("/profiles/verify/github")
def verify_github(
    payload: GitHubVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    cv_data = _profile_to_dict(profile)
    try:
        result = verify_github_profile(payload.url_or_username, cv_data)
    except (ValueError, UnsafeURLError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    saved = _upsert_verification(db, current_user.id, result)
    _log_activity(
        db,
        current_user.id,
        "GitHub Verification",
        f"Checked {saved.normalized_identifier}: {saved.verification_status}",
        status_str="warning" if saved.verification_status == "Verification Unavailable" else "success",
    )
    return {"verification": _verification_to_dict(saved)}


@app.post("/profiles/verify/linkedin")
def verify_linkedin(
    payload: LinkedInVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    cv_data = _profile_to_dict(profile)
    try:
        result = verify_linkedin_profile(payload.url, cv_data, user_confirmed=False)
    except (ValueError, UnsafeURLError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    saved = _upsert_verification(db, current_user.id, result)
    _log_activity(
        db,
        current_user.id,
        "LinkedIn Check",
        f"Submitted {saved.submitted_url}: {saved.verification_status}",
    )
    return {"verification": _verification_to_dict(saved)}


@app.post("/profiles/linkedin/confirm")
def confirm_linkedin(
    payload: LinkedInConfirmRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    cv_data = _profile_to_dict(profile)
    try:
        result = verify_linkedin_profile(
            payload.url,
            cv_data,
            user_confirmed=payload.confirmed,
            confirmation_note=payload.confirmation_note,
        )
    except (ValueError, UnsafeURLError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    saved = _upsert_verification(db, current_user.id, result)
    _log_activity(
        db,
        current_user.id,
        "LinkedIn Confirmation",
        f"User confirmation set to {saved.user_confirmed} for {saved.submitted_url}",
    )
    return {"verification": _verification_to_dict(saved)}


@app.post("/profiles/verify/portfolio")
def verify_portfolio(
    payload: PortfolioVerifyRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    cv_data = _profile_to_dict(profile)
    try:
        result = verify_portfolio_url(payload.url, cv_data)
    except (ValueError, UnsafeURLError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    saved = _upsert_verification(db, current_user.id, result)
    _log_activity(
        db,
        current_user.id,
        "Portfolio Check",
        f"Checked {saved.submitted_url}: {saved.verification_status}",
        status_str="warning" if saved.verification_status == "Verification Unavailable" else "success",
    )
    return {"verification": _verification_to_dict(saved)}


# -------------------- Skill Gap Analysis --------------------


@app.get("/skills/gap")
def skill_gap_analysis(
    career: str = "Python Developer",
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = _get_or_create_profile(db, current_user)
    user_skills = profile.skills or []
    user_skills_lower = {s.strip().lower() for s in user_skills if s.strip()}

    selected_career = career if career in CAREER_SKILL_TRACKS else "Python Developer"
    required = CAREER_SKILL_TRACKS[selected_career]
    matched = [req for req in required if req.lower() in user_skills_lower]
    missing = [req for req in required if req.lower() not in user_skills_lower]

    return {
        "career": selected_career,
        "available_careers": list(CAREER_SKILL_TRACKS.keys()),
        "profile_skills": user_skills,
        "required_skills": required,
        "matched_skills": matched,
        "missing_skills": missing,
        "readiness_percent": round((len(matched) / len(required)) * 100) if required else 0,
    }
