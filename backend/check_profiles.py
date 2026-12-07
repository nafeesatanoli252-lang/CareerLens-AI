
from database import SessionLocal
from models import ProfessionalProfile

db = SessionLocal()

try:
    profiles = db.query(ProfessionalProfile).limit(5).all()

    for p in profiles:
        print("\nName:", p.name)
        print("Job Title:", p.job_title)
        print("LinkedIn:", p.linkedin_url)
        print("Skills:", p.skills)
        print("Experience:", p.experience)
        print("Education:", p.education)
        print("Projects:", p.projects)
        print("Type:", p.profile_type)

finally:
    db.close()
