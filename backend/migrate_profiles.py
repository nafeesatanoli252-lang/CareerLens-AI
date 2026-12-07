
from sqlalchemy import text
from database import engine

columns = {
    "linkedin_url": "ALTER TABLE professional_profiles ADD COLUMN linkedin_url VARCHAR",
    "education": "ALTER TABLE professional_profiles ADD COLUMN education TEXT",
    "projects": "ALTER TABLE professional_profiles ADD COLUMN projects TEXT",
    "profile_type": "ALTER TABLE professional_profiles ADD COLUMN profile_type VARCHAR DEFAULT 'Synthetic'",
    "verification_status": "ALTER TABLE professional_profiles ADD COLUMN verification_status VARCHAR DEFAULT 'Unverified'",
}

with engine.begin() as conn:
    existing = {
        row[1] for row in conn.execute(
            text("PRAGMA table_info(professional_profiles)")
        )
    }

    for name, sql in columns.items():
        if name not in existing:
            conn.execute(text(sql))

print("Professional profiles table updated successfully!")
