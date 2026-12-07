
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field
from pypdf import PdfReader
from google import genai
from dotenv import load_dotenv
from io import BytesIO
import os
import uuid
from urllib.parse import urlsplit
import json
import pytesseract
import pypdfium2 as pdfium

from database import SessionLocal, engine, Base
import models
from models import (
    JobRole,
    ProfessionalProfile,
    SkillTestQuestion,
    SkillTestAttempt,
    UserSkillRating
)

# Load environment variables
load_dotenv(os.path.join(os.path.dirname(__file__), ".env"))


# Gemini API setup
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")

client = (
    genai.Client(api_key=GEMINI_API_KEY)
    if GEMINI_API_KEY else None
)


# Tesseract installation path
pytesseract.pytesseract.tesseract_cmd = (
    r"C:\Program Files\Tesseract-OCR\tesseract.exe"
)


# Create database tables
Base.metadata.create_all(bind=engine)


# FastAPI application
app = FastAPI(
    title="CareerLens AI",
    description="AI-powered Career Guidance Platform",
    version="1.0"
)


# Request Models
class CVRequest(BaseModel):
    extracted_text: str


class MatchRequest(BaseModel):
    skills: list[str]


class SkillTestRequest(BaseModel):
    skill_name: str


class SkillTestSubmitRequest(BaseModel):
    test_id: str
    answers: dict[str, str]

class SkillRatingRequest(BaseModel):
    skill_name: str
    self_rating: int


class EducationEntry(BaseModel):
    degree: str = ""
    university: str = ""
    department: str = ""
    start_year: str = ""
    graduation_year: str = ""
    details: str = ""


class ExperienceEntry(BaseModel):
    job_title: str = ""
    company_name: str = ""
    employment_type: str = ""
    start_date: str = ""
    end_date: str = ""
    description: str = ""


class ProjectEntry(BaseModel):
    name: str = ""
    description: str = ""
    technologies: list[str] = Field(default_factory=list)
    url: str = ""


class ProfileRequest(BaseModel):
    full_name: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin_url: str = ""
    github_url: str = ""
    portfolio_url: str = ""
    education: list[EducationEntry] = Field(default_factory=list)
    experience: list[ExperienceEntry] = Field(default_factory=list)
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    projects: list[ProjectEntry] = Field(default_factory=list)
    manual_fields: list[str] | None = None


class CareerGuidanceRequest(BaseModel):
    extracted_text: str


# React frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Upload folder
UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)
PROFILE_SCALAR_FIELDS = (
    "full_name",
    "email",
    "phone",
    "location",
    "linkedin_url",
    "github_url",
    "portfolio_url"
)
PROFILE_LIST_FIELDS = (
    "education",
    "experience",
    "technical_skills",
    "soft_skills",
    "projects"
)
PROFILE_FIELDS = PROFILE_SCALAR_FIELDS + PROFILE_LIST_FIELDS


def _stored_profile_value(profile, field):
    if not profile:
        return [] if field in PROFILE_LIST_FIELDS else ""

    value = getattr(profile, field)
    if field in PROFILE_LIST_FIELDS:
        return json.loads(value or "[]")
    return value or ""


def _profile_text(value):
    return value.strip() if isinstance(value, str) else ""


def _normalise_cv_entries(value, section):
    if not isinstance(value, list):
        return []

    entries = []
    for item in value:
        if isinstance(item, str):
            if section == "education":
                entries.append({
                    "degree": "",
                    "university": "",
                    "department": "",
                    "start_year": "",
                    "graduation_year": "",
                    "details": item
                })
            elif section == "experience":
                entries.append({
                    "job_title": "",
                    "company_name": "",
                    "employment_type": "",
                    "start_date": "",
                    "end_date": "",
                    "description": item
                })
            else:
                entries.append({
                    "name": "",
                    "description": item,
                    "technologies": [],
                    "url": ""
                })
        elif isinstance(item, dict):
            entries.append(item)
    return entries


def serialize_profile(profile, snapshot=None):
    cv_data = (
        json.loads(snapshot.extracted_data or "{}")
        if snapshot
        else {}
    )
    if snapshot:
        manual_fields = set(json.loads(snapshot.manual_fields or "[]"))
    else:
        manual_fields = {
            field for field in PROFILE_FIELDS
            if _stored_profile_value(profile, field)
        }

    result = {}
    field_sources = {}
    for field in PROFILE_FIELDS:
        stored_value = _stored_profile_value(profile, field)
        cv_value = cv_data.get(field)

        if field in manual_fields:
            result[field] = stored_value
            field_sources[field] = "manual"
        elif cv_value is not None:
            result[field] = cv_value
            field_sources[field] = (
                "cv" if cv_value else "unavailable"
            )
        else:
            result[field] = stored_value
            field_sources[field] = (
                "manual" if stored_value else "unavailable"
            )

    return {
        **result,
        "manual_fields": sorted(manual_fields),
        "field_sources": field_sources
    }


def update_cv_profile_snapshot(result, linkedin_url):
    cv_data = {
        "full_name": _profile_text(
            result.get("candidate_name") or result.get("full_name")
        ),
        "email": _profile_text(result.get("email")),
        "phone": _profile_text(result.get("phone")),
        "location": _profile_text(result.get("location")),
        "linkedin_url": _profile_text(linkedin_url),
        "github_url": _profile_text(result.get("github_url")),
        "portfolio_url": _profile_text(result.get("portfolio_url")),
        "education": _normalise_cv_entries(
            result.get("education"), "education"
        ),
        "experience": _normalise_cv_entries(
            result.get("experience"), "experience"
        ),
        "technical_skills": (
            [
                skill for skill in result.get("technical_skills", [])
                if isinstance(skill, str) and skill.strip()
            ]
            if isinstance(result.get("technical_skills"), list) else []
        ),
        "soft_skills": (
            [
                skill for skill in result.get("soft_skills", [])
                if isinstance(skill, str) and skill.strip()
            ]
            if isinstance(result.get("soft_skills"), list) else []
        ),
        "projects": _normalise_cv_entries(
            result.get("projects"), "projects"
        )
    }

    db = SessionLocal()
    try:
        profile = db.query(models.UserProfile).filter(
            models.UserProfile.id == 1
        ).first()
        snapshot = db.query(models.ProfileCVSnapshot).filter(
            models.ProfileCVSnapshot.id == 1
        ).first()

        if not snapshot:
            existing_manual_fields = [
                field for field in PROFILE_FIELDS
                if _stored_profile_value(profile, field)
            ]
            snapshot = models.ProfileCVSnapshot(
                id=1,
                manual_fields=json.dumps(existing_manual_fields)
            )
            db.add(snapshot)

        snapshot.extracted_data = json.dumps(cv_data)
        db.commit()
        db.refresh(snapshot)
        return serialize_profile(profile, snapshot)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


@app.get("/profile")
def get_profile():
    db = SessionLocal()
    try:
        profile = db.query(models.UserProfile).filter(
            models.UserProfile.id == 1
        ).first()
        snapshot = db.query(models.ProfileCVSnapshot).filter(
            models.ProfileCVSnapshot.id == 1
        ).first()
        return serialize_profile(profile, snapshot)
    finally:
        db.close()


@app.put("/profile")
def save_profile(data: ProfileRequest):
    db = SessionLocal()
    try:
        profile = db.query(models.UserProfile).filter(
            models.UserProfile.id == 1
        ).first()
        if not profile:
            profile = models.UserProfile(id=1)
            db.add(profile)

        for field in PROFILE_SCALAR_FIELDS:
            setattr(profile, field, getattr(data, field).strip())
        profile.education = json.dumps([
            entry.dict() for entry in data.education
        ])
        profile.experience = json.dumps([
            entry.dict() for entry in data.experience
        ])
        profile.technical_skills = json.dumps(data.technical_skills)
        profile.soft_skills = json.dumps(data.soft_skills)
        profile.projects = json.dumps([
            entry.dict() for entry in data.projects
        ])

        snapshot = db.query(models.ProfileCVSnapshot).filter(
            models.ProfileCVSnapshot.id == 1
        ).first()
        if not snapshot:
            snapshot = models.ProfileCVSnapshot(id=1, extracted_data="{}")
            db.add(snapshot)

        if data.manual_fields is None:
            manual_fields = [
                field for field in PROFILE_FIELDS
                if _stored_profile_value(profile, field)
            ]
        else:
            manual_fields = [
                field for field in data.manual_fields
                if field in PROFILE_FIELDS
            ]
        snapshot.manual_fields = json.dumps(sorted(set(manual_fields)))

        db.commit()
        db.refresh(profile)
        db.refresh(snapshot)
        return serialize_profile(profile, snapshot)
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


# Home API
@app.get("/")
def home():
    return {
        "message": "Welcome to CareerLens AI Backend!",
        "status": "Running"
    }


# Health Check API
@app.get("/health")
def health_check():
    return {"status": "Healthy"}


# Get job roles from database
@app.get("/job-roles")
def get_job_roles():

    db = SessionLocal()

    try:
        roles = db.query(JobRole).all()

        return [
            {
                "id": role.id,
                "role_name": role.role_name,
                "required_skills": json.loads(role.required_skills)
            }
            for role in roles
        ]

    finally:
        db.close()


# Recommend jobs based on CV skills
@app.post("/recommend-jobs")
def recommend_jobs(data: MatchRequest):

    db = SessionLocal()

    try:
        cv_skills = {
            skill.strip().lower()
            for skill in data.skills
            if skill and skill.strip()
        }

        roles = db.query(JobRole).all()
        recommendations = []

        for role in roles:

            required_skills = {
                skill.strip().lower()
                for skill in json.loads(role.required_skills)
                if skill and skill.strip()
            }

            matched_skills = cv_skills.intersection(required_skills)
            missing_skills = required_skills - cv_skills

            match_score = (
                len(matched_skills) / len(required_skills) * 100
                if required_skills else 0
            )

            recommendations.append({
                "job_role": role.role_name,
                "match_score": round(match_score, 2),
                "matched_skills": sorted(matched_skills),
                "missing_skills": sorted(missing_skills),
                "total_required_skills": len(required_skills),

                "match_category": (
                    "High Match" if match_score >= 70
                    else "Equivalent Match" if match_score >= 40
                    else "Low Match"
                )
            })

        recommendations.sort(
            key=lambda x: x["match_score"],
            reverse=True
        )

        return {
            "cv_skills": sorted(cv_skills),
            "total_job_roles": len(roles),
            "recommendations": recommendations
        }

    finally:
        db.close()


# Get professional profiles
@app.get("/profiles")
def get_profiles():

    db = SessionLocal()

    try:
        profiles = db.query(ProfessionalProfile).all()

        return [
            {
                "id": profile.id,
                "name": profile.name,
                "job_title": profile.job_title,
                "skills": json.loads(profile.skills),
                "experience": profile.experience,
                "linkedin_url": profile.linkedin_url,
                "education": profile.education,
                "projects": profile.projects,
                "profile_type": profile.profile_type,
                "verification_status": profile.verification_status
            }
            for profile in profiles
        ]

    finally:
        db.close()


# Match CV skills with professional profiles
@app.post("/match-profiles")
def match_profiles(data: MatchRequest):

    db = SessionLocal()

    try:
        cv_skills = {
            skill.strip().lower()
            for skill in data.skills
            if skill and skill.strip()
        }

        profiles = db.query(ProfessionalProfile).all()
        matches = []

        for profile in profiles:
            profile_skills = {
                skill.strip().lower()
                for skill in json.loads(profile.skills)
                if skill and skill.strip()
            }

            matched_skills = cv_skills.intersection(profile_skills)
            match_percentage = (
                round((len(matched_skills) / len(profile_skills)) * 100, 2)
                if profile_skills else 0
            )

            if matched_skills:
                matches.append({
                    "profile_id": profile.id,
                    "name": profile.name,
                    "job_title": profile.job_title,
                    "matched_skills": sorted(matched_skills),
                    "profile_type": profile.profile_type,
                    "match_percentage": match_percentage
                })

        matches.sort(
            key=lambda match: match["match_percentage"],
            reverse=True
        )

        return {
            "cv_skills": sorted(cv_skills),
            "total_profiles": len(profiles),
            "matches": matches
        }

    finally:
        db.close()


# CV Upload API
@app.post("/upload-cv")
async def upload_cv(file: UploadFile = File(...)):

    if not file.filename.lower().endswith(".pdf"):
        raise HTTPException(
            status_code=400,
            detail="Only PDF files are allowed."
        )

    contents = await file.read()

    if len(contents) > 5 * 1024 * 1024:
        raise HTTPException(
            status_code=400,
            detail="File size must be less than 5 MB."
        )

    if not contents.startswith(b"%PDF-"):
        raise HTTPException(
            status_code=400,
            detail="Invalid PDF file."
        )

    try:
        reader = PdfReader(BytesIO(contents))

        extracted_text = "\n".join(
            page.extract_text() or ""
            for page in reader.pages
        )

        # OCR if normal extraction returns empty text
        if not extracted_text.strip():

            pdf = pdfium.PdfDocument(BytesIO(contents))
            ocr_text = []

            for page in pdf:
                image = page.render(scale=2).to_pil()
                page_text = pytesseract.image_to_string(image)
                ocr_text.append(page_text)

            extracted_text = "\n".join(ocr_text)
            pdf.close()

    except Exception as e:
        raise HTTPException(
            status_code=400,
            detail=f"PDF processing failed: {str(e)}"
        )

    if not extracted_text.strip():
        raise HTTPException(
            status_code=400,
            detail="No readable text found, even after OCR."
        )

    saved_filename = f"{uuid.uuid4().hex}.pdf"
    file_path = os.path.join(UPLOAD_FOLDER, saved_filename)

    with open(file_path, "wb") as saved_file:
        saved_file.write(contents)

    return {
        "message": "CV uploaded and text extracted successfully!",
        "filename": file.filename,
        "saved_as": saved_filename,
        "pages": len(reader.pages),
        "extracted_text": extracted_text[:12000]
    }


def validate_linkedin_url(url):
    url = (url or "").strip()

    if not url:
        return {
            "linkedin_url": "",
            "url_present": False,
            "url_format_valid": False,
            "url_status": "Not Provided",
            "profile_data_status": "Not Available"
        }

    if url.startswith("www.linkedin.com/"):
        url = "https://" + url

    elif url.startswith("linkedin.com/"):
        url = "https://" + url

    parsed = urlsplit(url)

    valid = (
        parsed.scheme in ["http", "https"]
        and parsed.hostname in [
            "linkedin.com",
            "www.linkedin.com"
        ]
        and parsed.path.startswith("/in/")
        and len(parsed.path.strip("/").split("/")) == 2
        and bool(parsed.path.strip("/").split("/")[1])
    )

    return {
        "linkedin_url": url if valid else "",
        "url_present": True,
        "url_format_valid": valid,
        "url_status": (
            "Valid URL Format"
            if valid
            else "Invalid LinkedIn URL Format"
        ),
        "profile_data_status": (
            "Not Independently Verified"
            if valid
            else "Not Available"
        )
    }


def calculate_linkedin_evidence(linkedin_evidence):
    if (
        not isinstance(linkedin_evidence, dict)
        or not linkedin_evidence.get("url_format_valid")
    ):
        return {
            "score": 0,
            "max_score": 20,
            "status": "Not Available",
            "message": "Not Independently Verified: LinkedIn URL is missing or invalid."
        }

    return {
        "score": 2,
        "max_score": 20,
        "status": "URL Format Checked",
        "message": "Not Independently Verified: LinkedIn profile data is not accessed."
    }



# Gemini CV Analysis API
@app.post("/analyze-cv")
def analyze_cv(data: CVRequest):

    if not client:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key is missing. Check your .env file."
        )

    if not data.extracted_text.strip():
        raise HTTPException(
            status_code=400,
            detail="CV text cannot be empty."
        )

    prompt = f"""
    You are a professional AI career advisor.

    Analyze the following CV carefully.

    Return the result in valid JSON format with these exact fields:

    {{
        "candidate_name": "Full name of candidate",
        "email": "Email address or empty string",
        "phone": "Phone number or empty string",
        "location": "City or location or empty string",
        "linkedin_url": "LinkedIn profile URL or empty string",
        "github_url": "GitHub profile URL or empty string",
        "portfolio_url": "Portfolio website URL or empty string",
        "professional_summary": "Short professional summary",
        "technical_skills": ["Skill 1", "Skill 2"],
        "soft_skills": ["Skill 1", "Skill 2"],
        "education": ["Education details"],
        "experience": ["Work experience details"],
        "projects": ["Project 1", "Project 2"],
        "strengths": ["Strength 1", "Strength 2"],
        "weaknesses": ["Area to improve"],
        "career_paths": ["Career 1", "Career 2"],
        "suggestions": ["Suggestion 1", "Suggestion 2"]
    }}

    Important instructions:
    - Extract the candidate name exactly as written in the CV.
    - Extract email, phone and location only when explicitly present in the CV.
    - Extract the LinkedIn URL only if explicitly mentioned.
    - Extract GitHub and portfolio URLs only if explicitly mentioned.
    - Do not create or guess a LinkedIn URL.
    - Never invent missing contact details, locations, or website URLs.
    - Extract projects with their names and descriptions when available.
    - Extract technical skills only from the CV.
    - Extract every technical skill separately.
    - Never combine multiple skills into one string.
    - For example, extract "Python Django" as ["Python", "Django"].
    - Extract programming languages, frameworks, databases,
      tools, platforms and technologies separately.
    - Preserve exact skill names mentioned in the CV.
    - Extract soft skills only when supported by the CV.
    - Do not invent qualifications, skills, or experience.
    - If information is missing, return an empty list.
    - If a name, contact field, or URL is missing, return an empty string.
    - Keep all lists as JSON arrays of strings.
    - Give practical and beginner-friendly suggestions.

    CV TEXT:
    {data.extracted_text[:12000]}
    """

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config={
                "response_mime_type": "application/json"
            }
        )

        result = json.loads(response.text)
        # LinkedIn Evidence Analysis
        linkedin_evidence = validate_linkedin_url(
            result.get("linkedin_url", "")
        )

        linkedin_url = linkedin_evidence["linkedin_url"]
        linkedin_score = calculate_linkedin_evidence(linkedin_evidence)
        profile_data = update_cv_profile_snapshot(result, linkedin_url)

        existing_skills = (
            result.get("technical_skills", [])
            + result.get("soft_skills", [])
        )

        analysis = f"""
CANDIDATE NAME
{result.get("candidate_name") or "Not identified"}

LINKEDIN PROFILE
{linkedin_url or "Not provided"}

LINKEDIN URL STATUS
{linkedin_evidence["url_status"]}

PROFILE DATA STATUS
{linkedin_evidence["profile_data_status"]}

LINKEDIN EVIDENCE SCORE
{linkedin_score["score"]}/{linkedin_score["max_score"]} - {linkedin_score["status"]}
{linkedin_score["message"]}

PROFESSIONAL SUMMARY
{result.get("professional_summary", "Not available")}

TECHNICAL SKILLS
{", ".join(result.get("technical_skills", [])) or "Not identified"}

SOFT SKILLS
{", ".join(result.get("soft_skills", [])) or "Not identified"}

EDUCATION
{chr(10).join(result.get("education", [])) or "Not identified"}

WORK EXPERIENCE
{chr(10).join(result.get("experience", [])) or "Not identified"}

STRENGTHS
{chr(10).join(result.get("strengths", [])) or "Not identified"}

WEAKNESSES AND AREAS TO IMPROVE
{chr(10).join(result.get("weaknesses", [])) or "Not identified"}

RECOMMENDED CAREER PATHS
{chr(10).join(result.get("career_paths", [])) or "Not identified"}

CV IMPROVEMENT SUGGESTIONS
{chr(10).join(result.get("suggestions", [])) or "Not available"}
"""

        return {
            "message": "CV analyzed successfully!",
            "analysis": analysis,
            "candidate_name": result.get("candidate_name", ""),
            "email": _profile_text(result.get("email")),
            "phone": _profile_text(result.get("phone")),
            "location": _profile_text(result.get("location")),
            "linkedin_url": linkedin_url,
            "github_url": _profile_text(result.get("github_url")),
            "portfolio_url": _profile_text(result.get("portfolio_url")),
            "linkedin_evidence": linkedin_evidence,
            "linkedin_score": linkedin_score,
            "profile": profile_data,
            "professional_summary": result.get("professional_summary", ""),
            "technical_skills": result.get("technical_skills", []),
            "soft_skills": result.get("soft_skills", []),
            "existing_skills": existing_skills,
            "education": result.get("education", []),
            "experience": result.get("experience", []),
            "projects": result.get("projects", []),
            "strengths": result.get("strengths", []),
            "weaknesses": result.get("weaknesses", []),
            "career_paths": result.get("career_paths", []),
            "suggestions": result.get("suggestions", [])
        }

    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Gemini analysis failed: {str(e)}"
        )


@app.post("/career-guidance")
def career_guidance(data: CareerGuidanceRequest):
    if not client:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key is missing. Check your .env file."
        )

    extracted_text = data.extracted_text.strip()
    if not extracted_text:
        raise HTTPException(
            status_code=400,
            detail="Analyze a CV before requesting career guidance."
        )

    prompt = f"""
You are a practical career advisor. Use only the career information below.
Do not invent qualifications, skills, or experience. Clearly distinguish
suggestions from facts. Give focused next steps and opportunity directions.

CV information:
{extracted_text[:12000]}
"""

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt
        )
        if not response.text or not response.text.strip():
            raise HTTPException(
                status_code=502,
                detail="Gemini did not return career guidance."
            )
        return {"guidance": response.text.strip()}
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Career guidance failed: {str(e)}"
        )


# Generate Skill Test API
@app.post("/generate-skill-test")
def generate_skill_test(data: SkillTestRequest):

    if not client:
        raise HTTPException(
            status_code=500,
            detail="Gemini API key is missing."
        )

    if not data.skill_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Skill name cannot be empty."
        )

    prompt = f"""
    You are an expert technical interviewer.

    Generate exactly 10 multiple-choice questions
    to assess a candidate's knowledge of {data.skill_name}.

    Each question must have four options A, B, C, D,
    only one correct answer, and a short explanation.

    Return ONLY valid JSON in this format:

    {{
        "questions": [
            {{
                "question": "Question text",
                "options": {{
                    "A": "Option 1",
                    "B": "Option 2",
                    "C": "Option 3",
                    "D": "Option 4"
                }},
                "correct_answer": "A",
                "explanation": "Short explanation"
            }}
        ]
    }}

    Generate exactly 10 questions.
    """

    db = SessionLocal()

    try:
        response = client.models.generate_content(
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config={"response_mime_type": "application/json"}
        )

        result = json.loads(response.text)
        questions = result.get("questions", [])

        if len(questions) != 10:
            raise ValueError(
                "Exactly 10 questions were not generated."
            )

        test_id = str(uuid.uuid4())

        saved_questions = []

        for q in questions:

            saved_question = SkillTestQuestion(
                test_id=test_id,
                skill_name=data.skill_name,
                question=q["question"],
                options=json.dumps(q["options"]),
                correct_answer=q["correct_answer"],
                explanation=q.get("explanation", "")
            )

            db.add(saved_question)
            saved_questions.append(saved_question)

        db.commit()

        # Get generated database IDs
        for q in saved_questions:
            db.refresh(q)

        return {
            "message": "Skill test generated successfully!",
            "test_id": test_id,
            "skill_name": data.skill_name,
            "total_questions": len(saved_questions),

            "questions": [
                {
                    "id": q.id,
                    "question": q.question,
                    "options": json.loads(q.options)
                }
                for q in saved_questions
            ]
        }

    except Exception as e:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Skill test generation failed: {str(e)}"
        )

    finally:
        db.close()


# Submit and Evaluate Skill Test API
@app.post("/submit-skill-test")
def submit_skill_test(data: SkillTestSubmitRequest):

    db = SessionLocal()

    try:
        questions = db.query(SkillTestQuestion).filter(
            SkillTestQuestion.test_id == data.test_id
        ).all()

        if not questions:
            raise HTTPException(
                status_code=404,
                detail="Test not found."
            )

        # Check that all and only the question IDs belong to this test
        expected_ids = {str(q.id) for q in questions}

        if set(data.answers.keys()) != expected_ids:
            raise HTTPException(
                status_code=400,
                detail="Please submit answers for all questions using their correct IDs."
            )

        correct_answers = 0
        results = []

        for question in questions:

            selected_answer = data.answers[str(question.id)].strip().upper()

            if selected_answer not in ["A", "B", "C", "D"]:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid answer for question ID {question.id}."
                )

            is_correct = (
                selected_answer == question.correct_answer.strip().upper()
            )

            if is_correct:
                correct_answers += 1

            results.append({
                "question_id": question.id,
                "question": question.question,
                "your_answer": selected_answer,
                "correct_answer": question.correct_answer,
                "is_correct": is_correct,
                "explanation": question.explanation
            })

        total_questions = len(questions)

        score = (
            correct_answers / total_questions
        ) * 100

        attempt = SkillTestAttempt(
            skill_name=questions[0].skill_name,
            total_questions=total_questions,
            correct_answers=correct_answers,
            test_score=score,
            status="Completed"
        )

        db.add(attempt)
        db.commit()

        return {
            "message": "Skill test evaluated successfully!",
            "skill_name": questions[0].skill_name,
            "total_questions": total_questions,
            "correct_answers": correct_answers,
            "wrong_answers": total_questions - correct_answers,
            "test_score": round(score, 2),
            "results": results
        }

    except HTTPException:
        raise

    except Exception as e:
        db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Test evaluation failed: {str(e)}"
        )

    finally:
        db.close()
@app.post("/rate-skill")
def rate_skill(data: SkillRatingRequest):

    if not data.skill_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Skill name cannot be empty."
        )

    if data.self_rating < 1 or data.self_rating > 5:
        raise HTTPException(
            status_code=400,
            detail="Rating must be between 1 and 5."
        )

    db = SessionLocal()

    try:
        rating = UserSkillRating(
            skill_name=data.skill_name.strip(),
            self_rating=data.self_rating
        )

        db.add(rating)
        db.commit()
        db.refresh(rating)

        return {
            "message": "Skill rating saved successfully!",
            "id": rating.id,
            "skill_name": rating.skill_name,
            "self_rating": rating.self_rating
        }

    finally:
        db.close()
@app.get("/overall-skill-score/{skill_name}")
def overall_skill_score(skill_name: str):

    db = SessionLocal()

    try:
        rating = (
            db.query(UserSkillRating)
            .filter(
                UserSkillRating.skill_name.ilike(skill_name)
            )
            .order_by(UserSkillRating.id.desc())
            .first()
        )

        test = (
            db.query(SkillTestAttempt)
            .filter(
                SkillTestAttempt.skill_name.ilike(skill_name)
            )
            .order_by(SkillTestAttempt.id.desc())
            .first()
        )

        if not rating:
            raise HTTPException(
                status_code=404,
                detail="Self-rating not found for this skill."
            )

        if not test:
            raise HTTPException(
                status_code=404,
                detail="AI skill test result not found for this skill."
            )

        self_rating_percentage = (rating.self_rating / 5) * 100

        overall_score = (
            self_rating_percentage * 0.40
            + test.test_score * 0.60
        )

        return {
            "skill_name": skill_name,
            "self_rating": rating.self_rating,
            "self_rating_percentage": round(
                self_rating_percentage, 2
            ),
            "ai_test_score": test.test_score,
            "overall_skill_score": round(overall_score, 2)
        }

    finally:
        db.close()


@app.get("/skill-assessments")
def get_skill_assessments():
    db = SessionLocal()

    try:
        assessments = {}

        for rating in db.query(UserSkillRating).order_by(
            UserSkillRating.id.asc()
        ).all():
            skill_name = (rating.skill_name or "").strip()
            if not skill_name:
                continue
            key = skill_name.lower()
            assessments.setdefault(key, {
                "skill_name": skill_name,
                "self_rating": None,
                "self_rating_percentage": None,
                "ai_test_score": None,
                "overall_skill_score": None
            })
            assessments[key]["self_rating"] = rating.self_rating
            assessments[key]["self_rating_percentage"] = round(
                (rating.self_rating / 5) * 100, 2
            )

        for attempt in db.query(SkillTestAttempt).order_by(
            SkillTestAttempt.id.asc()
        ).all():
            skill_name = (attempt.skill_name or "").strip()
            if not skill_name:
                continue
            key = skill_name.lower()
            assessments.setdefault(key, {
                "skill_name": skill_name,
                "self_rating": None,
                "self_rating_percentage": None,
                "ai_test_score": None,
                "overall_skill_score": None
            })
            assessments[key]["ai_test_score"] = attempt.test_score

        for assessment in assessments.values():
            if (
                assessment["self_rating_percentage"] is not None
                and assessment["ai_test_score"] is not None
            ):
                assessment["overall_skill_score"] = round(
                    assessment["self_rating_percentage"] * 0.40
                    + assessment["ai_test_score"] * 0.60,
                    2
                )

        return sorted(
            assessments.values(),
            key=lambda item: item["skill_name"].lower()
        )
    finally:
        db.close()

        