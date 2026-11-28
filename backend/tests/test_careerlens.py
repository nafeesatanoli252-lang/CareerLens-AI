from __future__ import annotations

import os
import sys
from io import BytesIO
from pathlib import Path

import docx
import httpx
import pytest
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
from pypdf import PdfWriter

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

# Use a dedicated test SQLite database so tests never pollute development data
TEST_DB_PATH = BACKEND_DIR / "test_careerlens.db"
TEST_UPLOAD_DIR = BACKEND_DIR / "test_uploads"
os.environ["DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"

import database  # noqa: E402
import main  # noqa: E402
from services.profile_verifier import (  # noqa: E402
    verify_github_profile,
    verify_portfolio_url,
)


def make_text_pdf(lines: list[str]) -> bytes:
    """Create a valid single-page PDF with real selectable Helvetica text."""
    escaped = []
    for idx, line in enumerate(lines):
        safe = line.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        if idx == 0:
            escaped.append(f"50 760 Td ({safe}) Tj")
        else:
            escaped.append(f"0 -18 Td ({safe}) Tj")
    stream_data = ("BT /F1 12 Tf " + " ".join(escaped) + " ET").encode("latin-1", errors="ignore")

    objects = [
        b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
        b"2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
        (
            b"3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            b"/Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n"
        ),
        b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
        (
            f"5 0 obj\n<< /Length {len(stream_data)} >>\nstream\n".encode("ascii")
            + stream_data
            + b"\nendstream\nendobj\n"
        ),
    ]

    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(objects) + 1}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for off in offsets[1:]:
        pdf.extend(f"{off:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode(
            "ascii"
        )
    )
    return bytes(pdf)


def make_scanned_image_pdf(lines: list[str]) -> bytes:
    """Create a real image-only PDF (no selectable text layer) for OCR testing."""
    img = Image.new("RGB", (1400, 900), color="white")
    draw = ImageDraw.Draw(img)
    try:
        font = ImageFont.truetype("arial.ttf", 34)
    except Exception:
        font = ImageFont.load_default(size=34)

    y = 70
    for line in lines:
        draw.text((70, y), line, fill="black", font=font)
        y += 65

    buf = BytesIO()
    img.save(buf, format="PDF")
    return buf.getvalue()


def make_docx_bytes(paragraphs: list[str]) -> bytes:
    doc = docx.Document()
    for p in paragraphs:
        doc.add_paragraph(p)
    buf = BytesIO()
    doc.save(buf)
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    import shutil

    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    if TEST_UPLOAD_DIR.exists():
        shutil.rmtree(TEST_UPLOAD_DIR, ignore_errors=True)
    TEST_UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    original_upload_dir = main.UPLOAD_DIR
    main.UPLOAD_DIR = TEST_UPLOAD_DIR

    database.Base.metadata.drop_all(bind=database.engine)
    database.init_db()
    with TestClient(main.app) as c:
        yield c
    database.engine.dispose()
    main.UPLOAD_DIR = original_upload_dir
    if TEST_DB_PATH.exists():
        TEST_DB_PATH.unlink()
    if TEST_UPLOAD_DIR.exists():
        shutil.rmtree(TEST_UPLOAD_DIR, ignore_errors=True)


def register_and_headers(client: TestClient, email: str, name: str, password: str = "StrongPass123!") -> dict[str, str]:
    resp = client.post(
        "/auth/register",
        json={"email": email, "full_name": name, "password": password},
    )
    assert resp.status_code == 201, resp.text
    token = resp.json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_health_and_root(client: TestClient):
    root = client.get("/")
    assert root.status_code == 200
    assert root.json()["status"] == "Running"

    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["status"] == "Healthy"


def test_auth_and_user_isolation(client: TestClient):
    # Unauthenticated access blocked
    assert client.get("/dashboard").status_code == 401
    assert client.get("/cvs").status_code == 401

    headers_a = register_and_headers(client, "alice@example.com", "Alice Khan")
    headers_b = register_and_headers(client, "bob@example.com", "Bob Ali")

    # Duplicate email rejected
    dup = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "full_name": "Alice", "password": "Password123!"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad_login = client.post(
        "/auth/login",
        json={"email": "alice@example.com", "password": "WrongPassword"},
    )
    assert bad_login.status_code == 401

    # Alice uploads a CV
    pdf_bytes = make_text_pdf(
        [
            "Alice Khan",
            "alice@example.com",
            "+92 300 1234567",
            "Skills",
            "Python, FastAPI, React, SQL, Docker",
            "Education",
            "BS Computer Science, FAST University",
            "Experience",
            "Backend Developer Intern at TechCorp",
            "Projects",
            "CareerLens AI Platform",
            "Certifications",
            "AWS Cloud Practitioner",
        ]
    )
    upload = client.post(
        "/upload-cv",
        headers=headers_a,
        files={"file": ("alice_cv.pdf", pdf_bytes, "application/pdf")},
        data={"apply_to_profile": "true"},
    )
    assert upload.status_code == 201, upload.text
    cv_id = upload.json()["cv"]["id"]
    assert upload.json()["extraction_method"] == "pdf_text"
    assert upload.json()["ocr_used"] is False
    assert "Python" in upload.json()["extracted_data"]["skills"]
    assert upload.json()["extracted_data"]["email"] == "alice@example.com"

    # Bob CANNOT access, edit, or delete Alice's CV
    assert client.get(f"/cvs/{cv_id}", headers=headers_b).status_code == 404
    assert (
        client.put(
            f"/cvs/{cv_id}/extracted",
            headers=headers_b,
            json={"full_name": "Hijacked"},
        ).status_code
        == 404
    )
    assert client.delete(f"/cvs/{cv_id}", headers=headers_b).status_code == 404

    # Bob's dashboard remains empty
    bob_dash = client.get("/dashboard", headers=headers_b)
    assert bob_dash.status_code == 200
    assert bob_dash.json()["cv_summary"] is None
    assert bob_dash.json()["stats"]["skills_identified"] == 0


def test_cv_docx_review_and_error_cases(client: TestClient):
    headers = register_and_headers(client, "docxuser@example.com", "Sara Ahmed")

    # 1. Valid DOCX upload & extraction
    docx_bytes = make_docx_bytes(
        [
            "Sara Ahmed",
            "Email: sara.ahmed@example.com",
            "Phone: +1 415 555 0199",
            "Skills",
            "Python, Django, PostgreSQL, Git, GitHub",
            "Education",
            "BSc Software Engineering",
            "Projects",
            "Portfolio Tracker Web App",
        ]
    )
    resp = client.post(
        "/upload-cv",
        headers=headers,
        files={
            "file": (
                "sara_resume.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
        data={"apply_to_profile": "true"},
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["extraction_method"] == "docx"
    assert "Django" in body["extracted_data"]["skills"]
    cv_id = body["cv"]["id"]

    # 2. Review & edit extracted information persists to DB & profile
    edit_resp = client.put(
        f"/cvs/{cv_id}/extracted",
        headers=headers,
        json={
            "full_name": "Sara Ahmed",
            "email": "sara.ahmed@example.com",
            "phone": "+1 415 555 0199",
            "summary": "Backend engineer specializing in Python and Django.",
            "skills": ["Python", "Django", "PostgreSQL", "FastAPI", "Git"],
            "education": ["BSc Software Engineering"],
            "experience": ["Software Engineer at Acme Labs"],
            "projects": ["Portfolio Tracker Web App"],
            "certifications": ["Python Institute PCEP"],
            "sync_to_profile": True,
        },
    )
    assert edit_resp.status_code == 200
    assert "FastAPI" in edit_resp.json()["cv"]["extracted_data"]["skills"]

    prof = client.get("/profile", headers=headers)
    assert prof.status_code == 200
    assert "FastAPI" in prof.json()["profile"]["skills"]

    # 3. Invalid extension rejected
    bad_ext = client.post(
        "/upload-cv",
        headers=headers,
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert bad_ext.status_code == 400

    # 4. Empty file rejected
    empty_pdf = client.post(
        "/upload-cv",
        headers=headers,
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert empty_pdf.status_code == 400

    # 5. Corrupted PDF rejected
    corrupt_pdf = client.post(
        "/upload-cv",
        headers=headers,
        files={"file": ("bad.pdf", b"%PDF-1.4\nnot-really-a-pdf", "application/pdf")},
    )
    assert corrupt_pdf.status_code == 400

    # 6. Corrupted DOCX rejected
    corrupt_docx = client.post(
        "/upload-cv",
        headers=headers,
        files={"file": ("bad.docx", b"not-a-zip", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert corrupt_docx.status_code == 400

    # 7. Encrypted PDF rejected cleanly
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.encrypt("secret123")
    enc_buf = BytesIO()
    writer.write(enc_buf)
    enc_resp = client.post(
        "/upload-cv",
        headers=headers,
        files={"file": ("locked.pdf", enc_buf.getvalue(), "application/pdf")},
    )
    assert enc_resp.status_code == 400
    assert "encrypted" in enc_resp.json()["detail"].lower()


def test_ocr_fallback_for_scanned_pdf(client: TestClient):
    health = client.get("/health").json()
    if not health.get("ocr_available"):
        pytest.skip("Tesseract OCR binary is not installed in this environment.")

    headers = register_and_headers(client, "ocr@example.com", "OCR Tester")
    scanned_pdf = make_scanned_image_pdf(
        [
            "John Miller",
            "john.miller@example.com",
            "Skills: Python, React, SQL, Docker",
            "Education: BS Computer Science",
        ]
    )
    resp = client.post(
        "/upload-cv",
        headers=headers,
        files={"file": ("scanned_cv.pdf", scanned_pdf, "application/pdf")},
    )
    assert resp.status_code == 201, resp.text
    data = resp.json()
    assert data["ocr_used"] is True
    assert data["extraction_method"] == "pdf_ocr"
    assert "python" in data["extracted_text"].lower()


def test_profile_verifications_live_and_security(client: TestClient):
    headers = register_and_headers(client, "verify@example.com", "The Octocat")

    # Seed profile with skills for comparison
    client.put(
        "/profile",
        headers=headers,
        json={
            "full_name": "The Octocat",
            "email": "verify@example.com",
            "skills": ["Ruby", "HTML", "CSS", "Git", "GitHub"],
            "projects": ["Hello-World"],
        },
    )

    # 1. Live GitHub REST API: valid user (octocat)
    gh_valid = client.post(
        "/profiles/verify/github",
        headers=headers,
        json={"url_or_username": "https://github.com/octocat"},
    )
    assert gh_valid.status_code == 200, gh_valid.text
    gh_data = gh_valid.json()["verification"]
    assert gh_data["platform"] == "github"
    assert gh_data["normalized_identifier"] == "octocat"
    assert gh_data["verification_status"] in (
        "Partially Matched",
        "Profile Found",
        "Public Information Available",
    )
    assert gh_data["public_data"]["login"] == "octocat"
    assert isinstance(gh_data["public_data"]["repositories"], list)

    # 2. Live GitHub REST API: nonexistent user
    gh_missing = client.post(
        "/profiles/verify/github",
        headers=headers,
        json={"url_or_username": "nonexistent-careerlens-user-99999999"},
    )
    assert gh_missing.status_code == 200
    assert gh_missing.json()["verification"]["verification_status"] == "Verification Unavailable"

    # 3. Invalid GitHub input rejected with 400
    gh_bad = client.post(
        "/profiles/verify/github",
        headers=headers,
        json={"url_or_username": "https://evil.example.com/octocat"},
    )
    assert gh_bad.status_code == 400

    # 4. LinkedIn honest restriction & user-assisted confirmation
    li_check = client.post(
        "/profiles/verify/linkedin",
        headers=headers,
        json={"url": "https://www.linkedin.com/in/octocat-profile"},
    )
    assert li_check.status_code == 200
    li_ver = li_check.json()["verification"]
    assert li_ver["verification_status"] == "User Confirmation Required"
    assert li_ver["technical_check"]["automated_scraping_blocked"] is True

    li_confirm = client.post(
        "/profiles/linkedin/confirm",
        headers=headers,
        json={
            "url": "https://www.linkedin.com/in/octocat-profile",
            "confirmed": True,
            "confirmation_note": "Confirmed personal LinkedIn handle",
        },
    )
    assert li_confirm.status_code == 200
    assert li_confirm.json()["verification"]["user_confirmed"] is True
    assert li_confirm.json()["verification"]["verification_status"] == "URL Valid"

    # 5. Portfolio SSRF blocking
    for unsafe_url in [
        "http://127.0.0.1:8000/health",
        "http://localhost:8000/",
        "http://169.254.169.254/latest/meta-data/",
        "http://10.0.0.5/",
        "ftp://example.com/file",
        "http://user:pass@example.com/",
    ]:
        ssrf_resp = client.post(
            "/profiles/verify/portfolio",
            headers=headers,
            json={"url": unsafe_url},
        )
        assert ssrf_resp.status_code == 400, f"SSRF URL should be blocked: {unsafe_url}"

    # 6. Live portfolio URL check (example.com)
    pf_resp = client.post(
        "/profiles/verify/portfolio",
        headers=headers,
        json={"url": "https://example.com"},
    )
    assert pf_resp.status_code == 200, pf_resp.text
    pf_ver = pf_resp.json()["verification"]
    assert pf_ver["technical_check"]["reachable"] is True
    assert pf_ver["public_data"]["title"] == "Example Domain"
    assert "do not prove identity" in pf_ver["identity_disclaimer"].lower()

    # 7. Dashboard & Skill Gap reflect persisted state
    dash = client.get("/dashboard", headers=headers).json()
    assert len(dash["verifications"]) == 3
    assert dash["stats"]["verifications_submitted"] == 3
    assert len(dash["recent_activity"]) >= 3

    gap = client.get("/skills/gap?career=Frontend%20Developer", headers=headers).json()
    assert "HTML" in gap["matched_skills"]
    assert "CSS" in gap["matched_skills"]


def test_network_timeout_and_failure_handling():
    """Verify deterministic handling of network timeouts and connection failures."""

    class TimeoutTransport(httpx.BaseTransport):
        def handle_request(self, request):
            raise httpx.ReadTimeout("Simulated read timeout", request=request)

    with httpx.Client(transport=TimeoutTransport()) as timeout_client:
        res = verify_github_profile("octocat", {"full_name": "Test"}, http_client=timeout_client)
        assert res["verification_status"] == "Verification Unavailable"
        assert res["technical_check"]["error"] == "timeout"

    def failing_fetcher(_url: str):
        raise httpx.ConnectError("Simulated connection failure")

    pf_res = verify_portfolio_url(
        "https://example.com",
        {"full_name": "Test", "skills": ["Python"]},
        http_fetcher=failing_fetcher,
    )
    assert pf_res["verification_status"] == "Verification Unavailable"
    assert pf_res["technical_check"]["reachable"] is False


def test_logout_and_optional_gemini_guard(client: TestClient):
    headers = register_and_headers(client, "logout@example.com", "Logout User")
    me_ok = client.get("/auth/me", headers=headers)
    assert me_ok.status_code == 200

    # Without GEMINI_API_KEY, /analyze-cv returns an honest 503 message
    if not main.GEMINI_API_KEY:
        analyze_resp = client.post(
            "/analyze-cv",
            headers=headers,
            json={"extracted_text": "Python FastAPI developer with 2 years experience."},
        )
        assert analyze_resp.status_code == 503

    out = client.post("/auth/logout", headers=headers)
    assert out.status_code == 200
    assert client.get("/auth/me", headers=headers).status_code == 401

