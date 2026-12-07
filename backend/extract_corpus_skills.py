
import json
from database import SessionLocal
from models import CVSample
from google import genai
from dotenv import load_dotenv
import os
import time

load_dotenv()

client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

db = SessionLocal()

try:
    records = db.query(CVSample).filter(
        CVSample.extraction_status == "Pending"
    ).all()

    print("CVs to process:", len(records))

    for cv in records:
        resume_text = f"""
        Education: {cv.education}
        Skills and Achievements: {cv.skills_and_achievements}
        Experience: {cv.experience}
        Job Type: {cv.job_type}
        """

        prompt = f"""
        Extract technical and professional skills from this resume.

        Return ONLY valid JSON in this format:
        {{
            "skills": ["Python", "SQL", "Communication"]
        }}

        Resume:
        {resume_text}
        """

        try:
            response = client.models.generate_content(
                model="gemini-3.5-flash-lite",
                contents=prompt
            )

            result = response.text.strip()
            result = result.replace("```json", "").replace("```", "").strip()

            data = json.loads(result)

            cv.extracted_skills = json.dumps(data["skills"])
            cv.extraction_status = "Completed"

            db.commit()

            print(f"CV {cv.source_id}: Skills extracted")

        except Exception as error:
            db.rollback()
            print(f"CV {cv.source_id} failed:", error)
        time.sleep(5)

    print("Skill extraction process finished!")

finally:
    db.close()
