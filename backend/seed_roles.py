
import json
from database import SessionLocal
from models import JobRole

db = SessionLocal()

roles = {
    "Python Developer": [
        "Python", "Django", "REST APIs", "SQL", "Git", "GitHub"
    ],
    "Flutter Developer": [
        "Flutter", "Dart", "Firebase Firestore",
        "REST APIs", "State Management", "App Testing",
        "Git", "GitHub"
    ],
    "Frontend Developer": [
        "HTML", "CSS", "JavaScript", "React",
        "REST APIs", "Git", "GitHub"
    ]
}

for role_name, skills in roles.items():
    existing = db.query(JobRole).filter(
        JobRole.role_name == role_name
    ).first()

    if existing:
        existing.required_skills = json.dumps(skills)
    else:
        db.add(JobRole(
            role_name=role_name,
            required_skills=json.dumps(skills)
        ))

db.commit()
db.close()

print("Job roles updated successfully!")
