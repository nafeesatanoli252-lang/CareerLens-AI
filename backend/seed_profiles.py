
import json
from database import SessionLocal
from models import ProfessionalProfile

db = SessionLocal()

profiles = []

role_data = {
    "Python Developer": [
        "Python", "Django", "SQL", "REST APIs", "Git"
    ],
    "Flutter Developer": [
        "Flutter", "Dart", "Firebase Firestore", "Git"
    ],
    "Frontend Developer": [
        "HTML", "CSS", "JavaScript", "React", "Git"
    ]
}

for i in range(1, 121):
    role = list(role_data.keys())[(i - 1) % 3]

    profiles.append(
        ProfessionalProfile(
            name=f"Synthetic Demo Profile {i:03d}",
            job_title=role,
            skills=json.dumps(role_data[role]),
            experience=f"{(i % 5) + 1} years (sample data)"
        )
    )

existing_count = db.query(ProfessionalProfile).count()

if existing_count == 0:
    db.add_all(profiles)
    db.commit()

print(
    "Total professional demo profiles:",
    db.query(ProfessionalProfile).count()
)

db.close()
