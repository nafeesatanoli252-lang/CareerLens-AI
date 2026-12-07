
import json
from database import SessionLocal
from models import ProfessionalProfile

db = SessionLocal()

project_examples = {
    "Python Developer": [
        "Django REST API Project",
        "Python Data Management System",
        "Database Management Application"
    ],
    "Flutter Developer": [
        "Flutter Mobile Application",
        "Firebase Authentication App",
        "Mobile Task Management App"
    ],
    "Frontend Developer": [
        "React Web Application",
        "Responsive Portfolio Website",
        "Frontend Dashboard"
    ]
}

education_examples = [
    "BS Computer Science",
    "BS Software Engineering",
    "BS Information Technology"
]

try:
    profiles = db.query(ProfessionalProfile).all()

    for profile in profiles:
        if not profile.education:
            profile.education = education_examples[
                (profile.id - 1) % len(education_examples)
            ]

        if not profile.projects:
            projects = project_examples.get(
                profile.job_title,
                ["Sample Technical Project"]
            )
            profile.projects = json.dumps(projects)

    db.commit()
    print("Profile details updated successfully!")

except Exception as e:
    db.rollback()
    print("Error:", e)

finally:
    db.close()
