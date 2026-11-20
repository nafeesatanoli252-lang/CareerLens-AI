
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from pypdf import PdfReader
from google import genai
from dotenv import load_dotenv
from io import BytesIO
import os
import uuid
import json
import pytesseract
import pypdfium2 as pdfium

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

app = FastAPI(
    title="CareerLens AI",
    description="AI-powered Career Guidance Platform",
    version="1.0"
)

# React frontend connection
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_FOLDER = "uploads"
os.makedirs(UPLOAD_FOLDER, exist_ok=True)


@app.get("/")
def home():
    return {
        "message": "Welcome to CareerLens AI Backend!",
        "status": "Running"
    }


@app.get("/health")
def health_check():
    return {"status": "Healthy"}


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
                text = pytesseract.image_to_string(image)
                ocr_text.append(text)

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


# Request format for AI analysis
class CVRequest(BaseModel):
    extracted_text: str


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
            model="gemini-3.5-flash-lite",
            contents=prompt,
            config={
                "response_mime_type": "application/json"
            }
        )

        result = json.loads(response.text)

        # Combine technical and soft skills
        existing_skills = (
            result.get("technical_skills", [])
            + result.get("soft_skills", [])
        )

        # Create readable analysis for the existing frontend
        analysis = f"""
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
            "professional_summary": result.get("professional_summary", ""),
            "technical_skills": result.get("technical_skills", []),
            "soft_skills": result.get("soft_skills", []),
            "existing_skills": existing_skills,
            "education": result.get("education", []),
            "experience": result.get("experience", []),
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
