
from sqlalchemy import text
from database import engine

with engine.begin() as conn:
    existing = {
        row[1] for row in conn.execute(
            text("PRAGMA table_info(cv_samples)")
        )
    }

    if "extracted_skills" not in existing:
        conn.execute(text(
            "ALTER TABLE cv_samples ADD COLUMN extracted_skills TEXT"
        ))

    if "extraction_status" not in existing:
        conn.execute(text(
            "ALTER TABLE cv_samples ADD COLUMN extraction_status VARCHAR DEFAULT 'Pending'"
        ))

print("CV database updated successfully!")
