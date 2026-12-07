
from openpyxl import load_workbook
from database import engine, SessionLocal, Base
from models import CVSample
import models

# Create the new table
Base.metadata.create_all(bind=engine)

# Read Excel file
file_path = "CareerCorpus_51_Research_Assistant_CVs.xlsx"
workbook = load_workbook(file_path, data_only=True)
print("Available sheets:", workbook.sheetnames)
sheet = workbook[workbook.sheetnames[0]]

db = SessionLocal()
count = 0

try:
    for row in sheet.iter_rows(min_row=2, values_only=True):
        source_id = row[0]

        if source_id is None:
            continue

        source_id = str(int(source_id)) if isinstance(source_id, (int, float)) else str(source_id)

        # Skip duplicate records
        existing = db.query(CVSample).filter_by(
            source_id=source_id
        ).first()

        if existing:
            continue

        record = CVSample(
            source_id=source_id,
            domain=str(row[1] or ""),
            education=str(row[2] or ""),
            skills_and_achievements=str(row[3] or ""),
            experience=str(row[4] or ""),
            job_type=str(row[5] or ""),
            annotator_1=str(row[6] or ""),
            annotator_2=str(row[7] or ""),
            source="CareerCorpus"
        )

        db.add(record)
        count += 1

    db.commit()
    print(f"Successfully imported {count} CV records!")

except Exception as e:
    db.rollback()
    print("Import failed:", e)

finally:
    db.close()
