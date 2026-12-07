
from database import SessionLocal
from models import CVSample

db = SessionLocal()

try:
    total = db.query(CVSample).count()
    print("Total CareerCorpus CVs:", total)

    records = db.query(CVSample).limit(5).all()

    print("\nFirst 5 CV Records:")
    for cv in records:
        print(cv.source_id, "-", cv.domain, "-", cv.job_type)

finally:
    db.close()
