from __future__ import annotations

import re
import zipfile
from io import BytesIO
from typing import Any

import docx
import pypdfium2 as pdfium
import pytesseract
from pypdf import PdfReader

from config import MAX_CV_FILE_SIZE_BYTES, MAX_CV_FILE_SIZE_MB, resolve_tesseract_cmd


class CVProcessingError(Exception):
    """Raised when an uploaded CV cannot be validated or parsed."""


CANONICAL_SKILLS = [
    "Python",
    "JavaScript",
    "TypeScript",
    "React",
    "Next.js",
    "Vue",
    "Angular",
    "Node.js",
    "Express",
    "FastAPI",
    "Django",
    "Flask",
    "Flutter",
    "Dart",
    "Java",
    "Spring Boot",
    "C#",
    ".NET",
    "C++",
    "Go",
    "Rust",
    "SQL",
    "PostgreSQL",
    "MySQL",
    "SQLite",
    "MongoDB",
    "Firebase",
    "Firebase Firestore",
    "Redis",
    "HTML",
    "CSS",
    "Tailwind CSS",
    "Docker",
    "Kubernetes",
    "AWS",
    "Azure",
    "GCP",
    "Git",
    "GitHub",
    "REST APIs",
    "GraphQL",
    "Linux",
    "Machine Learning",
    "Deep Learning",
    "NLP",
    "PyTorch",
    "TensorFlow",
    "scikit-learn",
    "Pandas",
    "NumPy",
    "Figma",
    "CI/CD",
    "Pytest",
    "Jest",
    "App Testing",
    "State Management",
]

EMAIL_RE = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_RE = re.compile(
    r"(?:(?:\+|00)\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)\d{3,4}[\s.-]?\d{3,4}"
)
URL_RE = re.compile(r"https?://[^\s,;|)>\]\"']+", re.IGNORECASE)

SECTION_ALIASES: dict[str, tuple[str, ...]] = {
    "summary": (
        "summary",
        "professional summary",
        "career summary",
        "profile",
        "about me",
        "objective",
        "career objective",
    ),
    "skills": (
        "skills",
        "technical skills",
        "core skills",
        "key skills",
        "technologies",
        "tools & technologies",
        "competencies",
        "core competencies",
    ),
    "education": (
        "education",
        "academic background",
        "educational background",
        "qualifications",
        "academics",
    ),
    "experience": (
        "experience",
        "work experience",
        "professional experience",
        "employment history",
        "work history",
        "internships",
    ),
    "projects": (
        "projects",
        "key projects",
        "academic projects",
        "personal projects",
        "selected projects",
    ),
    "certifications": (
        "certifications",
        "certificates",
        "licenses & certifications",
        "licenses and certifications",
        "courses & certifications",
    ),
}

HEADER_IGNORE_WORDS = {
    "curriculum vitae",
    "resume",
    "cv",
    "profile",
    "contact",
    "summary",
    "skills",
    "education",
    "experience",
    "projects",
    "certifications",
}


def extract_cv_text(filename: str, contents: bytes) -> dict[str, Any]:
    """Validate and extract text from PDF (with Tesseract OCR fallback) or DOCX."""
    if not filename:
        raise CVProcessingError("Filename is missing.")

    lower_name = filename.lower().strip()
    if lower_name.endswith(".pdf"):
        file_type = "pdf"
    elif lower_name.endswith(".docx"):
        file_type = "docx"
    else:
        raise CVProcessingError("Unsupported file format. Only PDF and DOCX files are allowed.")

    if not contents:
        raise CVProcessingError("Uploaded file is empty (0 bytes).")

    if len(contents) > MAX_CV_FILE_SIZE_BYTES:
        raise CVProcessingError(f"File size must be {MAX_CV_FILE_SIZE_MB} MB or less.")

    if file_type == "pdf":
        return _extract_pdf_text(contents)
    return _extract_docx_text(contents)


def _extract_pdf_text(contents: bytes) -> dict[str, Any]:
    if not contents.startswith(b"%PDF-"):
        raise CVProcessingError("Invalid or corrupted PDF file (missing %PDF header).")

    try:
        reader = PdfReader(BytesIO(contents))
    except Exception as exc:
        raise CVProcessingError(f"Corrupted or unreadable PDF file: {exc}") from exc

    if reader.is_encrypted:
        raise CVProcessingError(
            "This PDF is encrypted or password-protected. Please upload an unlocked PDF."
        )

    page_count = len(reader.pages)
    if page_count == 0:
        raise CVProcessingError("PDF contains zero pages.")

    try:
        extracted_pages = [page.extract_text() or "" for page in reader.pages]
    except Exception as exc:
        raise CVProcessingError(f"Failed to read text from PDF pages: {exc}") from exc

    extracted_text = "\n".join(extracted_pages).strip()
    if len(re.sub(r"\s+", "", extracted_text)) >= 20:
        return {
            "file_type": "pdf",
            "page_count": page_count,
            "extraction_method": "pdf_text",
            "ocr_used": False,
            "raw_text": extracted_text,
        }

    # Fallback to Tesseract OCR for scanned/image-based PDFs
    tesseract_cmd = resolve_tesseract_cmd()
    if not tesseract_cmd:
        raise CVProcessingError(
            "No selectable text was found in this PDF, and Tesseract OCR is not available on the server."
        )

    pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
    ocr_pages: list[str] = []
    pdf_doc = None
    try:
        pdf_doc = pdfium.PdfDocument(BytesIO(contents))
        max_ocr_pages = min(len(pdf_doc), 15)
        for idx in range(max_ocr_pages):
            page = pdf_doc[idx]
            bitmap = page.render(scale=2)
            pil_image = bitmap.to_pil()
            page_text = pytesseract.image_to_string(pil_image) or ""
            if page_text.strip():
                ocr_pages.append(page_text.strip())
    except Exception as exc:
        raise CVProcessingError(f"OCR processing failed: {exc}") from exc
    finally:
        if pdf_doc is not None:
            pdf_doc.close()

    ocr_text = "\n\n".join(ocr_pages).strip()
    if not ocr_text:
        raise CVProcessingError("No readable text found in this PDF, even after OCR.")

    return {
        "file_type": "pdf",
        "page_count": page_count,
        "extraction_method": "pdf_ocr",
        "ocr_used": True,
        "raw_text": ocr_text,
    }


def _extract_docx_text(contents: bytes) -> dict[str, Any]:
    if not contents.startswith(b"PK\x03\x04"):
        raise CVProcessingError("Invalid or corrupted DOCX file.")

    try:
        with zipfile.ZipFile(BytesIO(contents)) as zf:
            if "word/document.xml" not in zf.namelist():
                raise CVProcessingError("Invalid DOCX structure (missing word/document.xml).")
        document = docx.Document(BytesIO(contents))
    except CVProcessingError:
        raise
    except Exception as exc:
        raise CVProcessingError(f"Corrupted or unreadable DOCX file: {exc}") from exc

    lines: list[str] = []
    for paragraph in document.paragraphs:
        text = paragraph.text.strip()
        if text:
            lines.append(text)

    for table in document.tables:
        for row in table.rows:
            cells = [cell.text.strip() for cell in row.cells if cell.text.strip()]
            if cells:
                row_text = " | ".join(dict.fromkeys(cells))
                if row_text not in lines:
                    lines.append(row_text)

    combined = "\n".join(lines).strip()
    if not combined:
        raise CVProcessingError("The DOCX file contains no readable text.")

    return {
        "file_type": "docx",
        "page_count": max(1, len(document.sections)),
        "extraction_method": "docx",
        "ocr_used": False,
        "raw_text": combined,
    }


def _normalize_heading(line: str) -> str:
    cleaned = re.sub(r"[:\-–—•|]+$", "", line.strip()).strip().lower()
    return re.sub(r"\s+", " ", cleaned)


def _match_section(line: str) -> str | None:
    normalized = _normalize_heading(line)
    if not normalized or len(normalized) > 45:
        return None
    for section, aliases in SECTION_ALIASES.items():
        if normalized in aliases:
            return section
    return None


def _split_sections(raw_text: str) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {
        "header": [],
        "summary": [],
        "skills": [],
        "education": [],
        "experience": [],
        "projects": [],
        "certifications": [],
    }
    current = "header"
    for raw_line in raw_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue

        matched = _match_section(line)
        if matched:
            current = matched
            continue

        # Handle inline section prefixes like "Skills: Python, React"
        inline_matched = False
        if ":" in line:
            prefix, rest = line.split(":", 1)
            sec = _match_section(prefix)
            if sec and rest.strip():
                sections[sec].append(rest.strip())
                current = sec
                inline_matched = True
        if not inline_matched:
            sections[current].append(line)

    return sections


def _extract_name(raw_text: str, header_lines: list[str], email: str) -> str:
    for line in header_lines[:8]:
        labeled = re.match(r"^(?:full\s*name|name)\s*[:\-]\s*(.+)$", line, re.IGNORECASE)
        if labeled:
            return labeled.group(1).strip()[:120]

    for line in header_lines[:6]:
        lower = line.lower()
        if lower in HEADER_IGNORE_WORDS:
            continue
        if EMAIL_RE.search(line) or URL_RE.search(line) or PHONE_RE.search(line):
            continue
        if any(ch.isdigit() for ch in line):
            continue
        words = [w for w in re.split(r"\s+", line.strip()) if w]
        if 2 <= len(words) <= 4 and all(re.match(r"^[A-Za-z][A-Za-z'.-]*$", w) for w in words):
            return " ".join(words)

    if email:
        local = email.split("@", 1)[0]
        parts = [p for p in re.split(r"[._-]+", local) if p.isalpha() and len(p) > 1]
        if 2 <= len(parts) <= 3:
            return " ".join(p.capitalize() for p in parts)

    # Last fallback: scan first 5 lines for a clean 2-3 word name
    for line in raw_text.splitlines()[:5]:
        cleaned = line.strip()
        words = cleaned.split()
        if 2 <= len(words) <= 3 and all(w.isalpha() for w in words):
            if cleaned.lower() not in HEADER_IGNORE_WORDS:
                return cleaned
    return ""


def _extract_phone(raw_text: str) -> str:
    for match in PHONE_RE.finditer(raw_text):
        candidate = match.group(0).strip()
        digits = re.sub(r"\D", "", candidate)
        if 7 <= len(digits) <= 15:
            return candidate
    return ""


def _extract_skills(raw_text: str, skill_lines: list[str]) -> list[str]:
    found: list[str] = []
    seen_lower: set[str] = set()

    def add_skill(skill: str) -> None:
        cleaned = re.sub(r"^[•\-\*\u2022\s]+", "", skill).strip()
        if not cleaned or len(cleaned) > 60:
            return
        key = cleaned.lower()
        if key not in seen_lower:
            seen_lower.add(key)
            found.append(cleaned)

    # 1. Items explicitly listed under the Skills section
    for line in skill_lines:
        parts = re.split(r"[,|;/•\u2022]+", line)
        for part in parts:
            item = part.strip()
            if item and len(item.split()) <= 5 and not EMAIL_RE.search(item):
                add_skill(item)

    # 2. Canonical skill matches that actually appear in the CV text
    for canonical in CANONICAL_SKILLS:
        escaped = re.escape(canonical)
        pattern = rf"(?<![A-Za-z0-9]){escaped}(?![A-Za-z0-9])"
        if re.search(pattern, raw_text, re.IGNORECASE):
            add_skill(canonical)

    return found


def _clean_entries(lines: list[str], limit: int = 12) -> list[str]:
    entries: list[str] = []
    for line in lines:
        cleaned = re.sub(r"^[•\-\*\u2022\s]+", "", line).strip()
        if cleaned and cleaned not in entries:
            entries.append(cleaned)
        if len(entries) >= limit:
            break
    return entries


def extract_structured_cv_data(raw_text: str) -> dict[str, Any]:
    """Deterministically extract structured career fields from real CV text without inventing data."""
    sections = _split_sections(raw_text)

    email_match = EMAIL_RE.search(raw_text)
    email = email_match.group(0) if email_match else ""
    phone = _extract_phone(raw_text)
    full_name = _extract_name(raw_text, sections["header"], email)

    urls = [u.rstrip(".,;)") for u in URL_RE.findall(raw_text)]
    github_url = next((u for u in urls if "github.com/" in u.lower()), "")
    linkedin_url = next((u for u in urls if "linkedin.com/" in u.lower()), "")
    portfolio_url = next(
        (u for u in urls if "github.com/" not in u.lower() and "linkedin.com/" not in u.lower()),
        "",
    )

    skills = _extract_skills(raw_text, sections["skills"])
    education = _clean_entries(sections["education"])
    experience = _clean_entries(sections["experience"])
    projects = _clean_entries(sections["projects"])
    certifications = _clean_entries(sections["certifications"])
    summary = " ".join(sections["summary"]).strip()[:1000]

    # Heuristic fallback for education lines if no dedicated Education header was detected
    if not education:
        degree_re = re.compile(
            r"\b(B\.?S\.?|B\.?Sc\.?|M\.?S\.?|M\.?Sc\.?|Bachelor|Master|Ph\.?D|University|Institute of)\b",
            re.IGNORECASE,
        )
        for line in raw_text.splitlines():
            s = line.strip()
            if s and degree_re.search(s) and len(s) <= 180:
                education.append(s)
            if len(education) >= 5:
                break

    return {
        "full_name": full_name,
        "email": email,
        "phone": phone,
        "summary": summary,
        "skills": skills,
        "education": education,
        "experience": experience,
        "projects": projects,
        "certifications": certifications,
        "detected_links": {
            "github": github_url,
            "linkedin": linkedin_url,
            "portfolio": portfolio_url,
        },
    }
