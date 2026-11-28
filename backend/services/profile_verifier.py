from __future__ import annotations

import re
from typing import Any
from urllib.parse import urlparse

import httpx
from bs4 import BeautifulSoup

from config import GITHUB_TOKEN, LINKEDIN_CLIENT_ID
from security import UnsafeURLError, safe_http_get, validate_public_url

IDENTITY_DISCLAIMER = (
    "Technical URL checks and public profile matches do not prove identity, "
    "employment history, academic credentials, or project ownership."
)

GITHUB_USERNAME_RE = re.compile(r"^[a-zA-Z0-9](?:[a-zA-Z0-9]|-(?=[a-zA-Z0-9])){0,38}$")
RESERVED_GITHUB_PATHS = {
    "about",
    "collections",
    "explore",
    "features",
    "issues",
    "login",
    "marketplace",
    "orgs",
    "pricing",
    "pulls",
    "search",
    "settings",
    "signup",
    "sponsors",
    "topics",
    "trending",
}


def _name_tokens(value: str) -> set[str]:
    return {t.lower() for t in re.findall(r"[A-Za-z]{2,}", value or "")}


def _compare_with_cv(
    *,
    cv_data: dict[str, Any],
    candidate_name: str = "",
    observed_terms: list[str] | None = None,
    searchable_text: str = "",
) -> dict[str, Any]:
    cv_name = (cv_data.get("full_name") or "").strip()
    cv_skills = [str(s).strip() for s in (cv_data.get("skills") or []) if str(s).strip()]
    cv_projects = [str(p).strip() for p in (cv_data.get("projects") or []) if str(p).strip()]

    observed_lower = {t.lower() for t in (observed_terms or []) if t}
    text_lower = (searchable_text or "").lower()

    matched_skills: list[str] = []
    for skill in cv_skills:
        s_low = skill.lower()
        if s_low in observed_lower or (
            len(s_low) >= 2
            and re.search(rf"(?<![a-z0-9]){re.escape(s_low)}(?![a-z0-9])", text_lower)
        ):
            matched_skills.append(skill)

    matched_projects: list[str] = []
    for proj in cv_projects:
        proj_words = [w.lower() for w in re.findall(r"[A-Za-z0-9]{3,}", proj)]
        if proj_words and any(w in text_lower for w in proj_words[:3]):
            matched_projects.append(proj)

    cv_tokens = _name_tokens(cv_name)
    cand_tokens = _name_tokens(candidate_name)
    name_overlap = sorted(cv_tokens & cand_tokens) if (cv_tokens and cand_tokens) else []
    name_status = "not_comparable"
    if cv_tokens and cand_tokens:
        name_status = "matched" if name_overlap else "mismatch"

    return {
        "cv_has_data": bool(cv_name or cv_skills or cv_projects),
        "name_comparison": name_status,
        "name_overlap": name_overlap,
        "matched_skills": matched_skills,
        "matched_projects": matched_projects,
        "cv_skill_count": len(cv_skills),
    }


def parse_github_username(submitted_input: str) -> tuple[str, str]:
    raw = (submitted_input or "").strip()
    if not raw:
        raise ValueError("GitHub URL or username is required.")

    if "://" in raw or raw.lower().startswith("github.com"):
        normalized_input = raw if "://" in raw else f"https://{raw}"
        validate_public_url(normalized_input, resolve_dns=False)
        parsed = urlparse(normalized_input)
        host = (parsed.hostname or "").lower()
        if host not in ("github.com", "www.github.com"):
            raise ValueError("URL must point to github.com.")
        parts = [p for p in parsed.path.split("/") if p]
        if not parts:
            raise ValueError("GitHub URL must include a username.")
        username = parts[0]
    else:
        username = raw.lstrip("@")

    if username.lower() in RESERVED_GITHUB_PATHS or not GITHUB_USERNAME_RE.match(username):
        raise ValueError("Invalid GitHub username format.")

    return username, f"https://github.com/{username}"


def verify_github_profile(
    submitted_input: str,
    cv_data: dict[str, Any],
    *,
    http_client: httpx.Client | None = None,
) -> dict[str, Any]:
    """Verify a GitHub profile using the official GitHub REST API and compare with CV."""
    username, canonical_url = parse_github_username(submitted_input)

    headers = {
        "Accept": "application/vnd.github+json",
        "User-Agent": "CareerLens-AI-Verifier/1.0",
    }
    if GITHUB_TOKEN:
        headers["Authorization"] = f"Bearer {GITHUB_TOKEN}"

    api_user_url = f"https://api.github.com/users/{username}"
    api_repos_url = f"https://api.github.com/users/{username}/repos?sort=updated&per_page=10"

    try:
        owns_client = http_client is None
        client = http_client or httpx.Client(timeout=8.0)
        try:
            user_resp = client.get(api_user_url, headers=headers)
            if user_resp.status_code == 404:
                return {
                    "platform": "github",
                    "submitted_url": canonical_url,
                    "normalized_identifier": username,
                    "verification_status": "Verification Unavailable",
                    "status_detail": f"GitHub profile '{username}' was not found (HTTP 404).",
                    "identity_disclaimer": IDENTITY_DISCLAIMER,
                    "technical_check": {
                        "url_valid": True,
                        "api_reachable": True,
                        "http_status": 404,
                        "profile_exists": False,
                    },
                    "public_data": {},
                    "cv_comparison": {},
                }

            if user_resp.status_code in (403, 429):
                return {
                    "platform": "github",
                    "submitted_url": canonical_url,
                    "normalized_identifier": username,
                    "verification_status": "Verification Unavailable",
                    "status_detail": (
                        f"GitHub API rate limit or access restriction (HTTP {user_resp.status_code}). "
                        "Configure GITHUB_TOKEN in .env for higher limits."
                    ),
                    "identity_disclaimer": IDENTITY_DISCLAIMER,
                    "technical_check": {
                        "url_valid": True,
                        "api_reachable": True,
                        "http_status": user_resp.status_code,
                        "profile_exists": None,
                    },
                    "public_data": {},
                    "cv_comparison": {},
                }

            user_resp.raise_for_status()
            profile = user_resp.json()

            repos_resp = client.get(api_repos_url, headers=headers)
            repos_data = repos_resp.json() if repos_resp.status_code == 200 else []
        finally:
            if owns_client:
                client.close()
    except httpx.TimeoutException:
        return {
            "platform": "github",
            "submitted_url": canonical_url,
            "normalized_identifier": username,
            "verification_status": "Verification Unavailable",
            "status_detail": "GitHub API request timed out.",
            "identity_disclaimer": IDENTITY_DISCLAIMER,
            "technical_check": {
                "url_valid": True,
                "api_reachable": False,
                "error": "timeout",
            },
            "public_data": {},
            "cv_comparison": {},
        }
    except httpx.HTTPError as exc:
        return {
            "platform": "github",
            "submitted_url": canonical_url,
            "normalized_identifier": username,
            "verification_status": "Verification Unavailable",
            "status_detail": f"GitHub API request failed: {exc}",
            "identity_disclaimer": IDENTITY_DISCLAIMER,
            "technical_check": {
                "url_valid": True,
                "api_reachable": False,
                "error": str(exc),
            },
            "public_data": {},
            "cv_comparison": {},
        }

    repos = [
        {
            "name": r.get("name", ""),
            "description": r.get("description") or "",
            "language": r.get("language") or "",
            "stars": r.get("stargazers_count", 0),
            "url": r.get("html_url", ""),
            "updated_at": r.get("updated_at", ""),
        }
        for r in (repos_data if isinstance(repos_data, list) else [])
        if isinstance(r, dict)
    ]

    languages = sorted({r["language"] for r in repos if r.get("language")})
    searchable_parts = [
        profile.get("name") or "",
        profile.get("bio") or "",
        profile.get("company") or "",
        profile.get("blog") or "",
        " ".join(languages),
        " ".join(f"{r['name']} {r['description']}" for r in repos),
    ]
    comparison = _compare_with_cv(
        cv_data=cv_data,
        candidate_name=profile.get("name") or "",
        observed_terms=languages,
        searchable_text=" ".join(searchable_parts),
    )

    if not comparison["cv_has_data"]:
        status_label = "Profile Found"
        detail = (
            f"Public GitHub profile '{username}' found with {profile.get('public_repos', 0)} "
            "public repositories. Upload or complete your CV to compare details."
        )
    elif (
        comparison["name_comparison"] == "mismatch"
        and not comparison["matched_skills"]
        and not comparison["matched_projects"]
    ):
        status_label = "Possible Mismatch"
        detail = (
            f"GitHub profile '{username}' ({profile.get('name') or 'no display name'}) "
            "does not match the name or skills extracted from your CV."
        )
    elif (
        comparison["name_comparison"] == "matched"
        or comparison["matched_skills"]
        or comparison["matched_projects"]
    ):
        status_label = "Partially Matched"
        detail = (
            f"GitHub profile '{username}' is public and shows overlap with your CV "
            f"({len(comparison['matched_skills'])} skills, {len(comparison['matched_projects'])} projects)."
        )
    else:
        status_label = "Public Information Available"
        detail = (
            f"GitHub profile '{username}' is publicly available, though limited CV overlap was detected."
        )

    return {
        "platform": "github",
        "submitted_url": profile.get("html_url") or canonical_url,
        "normalized_identifier": username,
        "verification_status": status_label,
        "status_detail": detail,
        "identity_disclaimer": IDENTITY_DISCLAIMER,
        "technical_check": {
            "url_valid": True,
            "api_reachable": True,
            "http_status": 200,
            "profile_exists": True,
        },
        "public_data": {
            "login": profile.get("login", username),
            "name": profile.get("name") or "",
            "bio": profile.get("bio") or "",
            "company": profile.get("company") or "",
            "location": profile.get("location") or "",
            "blog": profile.get("blog") or "",
            "public_repos": profile.get("public_repos", 0),
            "followers": profile.get("followers", 0),
            "languages": languages,
            "repositories": repos,
        },
        "cv_comparison": comparison,
    }


def validate_linkedin_url(submitted_url: str) -> tuple[str, str]:
    raw = (submitted_url or "").strip()
    if not raw:
        raise ValueError("LinkedIn profile URL is required.")

    validate_public_url(raw, resolve_dns=False)
    parsed = urlparse(raw)
    host = (parsed.hostname or "").lower()
    if not (host == "linkedin.com" or host.endswith(".linkedin.com")):
        raise ValueError("URL must point to linkedin.com.")

    parts = [p for p in parsed.path.split("/") if p]
    if len(parts) < 2 or parts[0].lower() not in ("in", "pub"):
        raise ValueError("LinkedIn URL must be a profile URL such as https://www.linkedin.com/in/your-handle.")

    slug = parts[1].strip()
    if not slug or len(slug) > 120:
        raise ValueError("Invalid LinkedIn profile handle.")

    return slug, f"https://www.linkedin.com/{parts[0].lower()}/{slug}"


def verify_linkedin_profile(
    submitted_url: str,
    cv_data: dict[str, Any],
    *,
    user_confirmed: bool = False,
    confirmation_note: str = "",
) -> dict[str, Any]:
    """
    Validate LinkedIn URL format honestly without scraping or bypassing platform protections.
    """
    slug, canonical_url = validate_linkedin_url(submitted_url)
    oauth_configured = bool(LINKEDIN_CLIENT_ID)

    # Check whether the LinkedIn slug tokens loosely resemble the CV name (purely local check)
    cv_tokens = _name_tokens(cv_data.get("full_name") or "")
    slug_tokens = _name_tokens(slug.replace("-", " "))
    slug_overlap = sorted(cv_tokens & slug_tokens) if (cv_tokens and slug_tokens) else []

    if user_confirmed:
        status_label = "URL Valid"
        detail = (
            "LinkedIn profile URL format is valid and user-confirmed. "
            "Automated profile retrieval is restricted by LinkedIn without authorized OAuth access."
        )
    else:
        status_label = "User Confirmation Required"
        detail = (
            "LinkedIn profile URL format is valid, but automated verification is restricted by "
            "LinkedIn platform policies (no scraping or auth bypass). Please confirm ownership manually."
        )

    return {
        "platform": "linkedin",
        "submitted_url": canonical_url,
        "normalized_identifier": slug,
        "verification_status": status_label,
        "status_detail": detail,
        "identity_disclaimer": IDENTITY_DISCLAIMER,
        "technical_check": {
            "url_valid": True,
            "automated_scraping_blocked": True,
            "official_oauth_configured": oauth_configured,
            "user_confirmed": user_confirmed,
        },
        "public_data": {
            "profile_slug": slug,
            "note": (
                "Official LinkedIn profile fields are only accessible when an authorized "
                "LinkedIn OAuth flow is configured and completed by the user."
            ),
        },
        "cv_comparison": {
            "slug_name_overlap": slug_overlap,
            "user_confirmation_note": confirmation_note.strip(),
        },
        "user_confirmed": user_confirmed,
        "user_confirmation_note": confirmation_note.strip(),
    }


def verify_portfolio_url(
    submitted_url: str,
    cv_data: dict[str, Any],
    *,
    http_fetcher=safe_http_get,
) -> dict[str, Any]:
    """
    Validate and safely inspect a public portfolio website (with SSRF protection),
    then compare public metadata with CV data.
    """
    raw = (submitted_url or "").strip()
    if not raw:
        raise ValueError("Portfolio URL is required.")

    # Pre-validate syntax & SSRF rules before making any network call
    validate_public_url(raw, resolve_dns=True)
    parsed = urlparse(raw)
    domain = (parsed.hostname or "").lower()

    try:
        response, final_url, redirects = http_fetcher(raw)
    except UnsafeURLError:
        raise
    except httpx.TimeoutException:
        return {
            "platform": "portfolio",
            "submitted_url": raw,
            "normalized_identifier": domain,
            "verification_status": "Verification Unavailable",
            "status_detail": "Portfolio website timed out before responding.",
            "identity_disclaimer": IDENTITY_DISCLAIMER,
            "technical_check": {
                "url_valid": True,
                "reachable": False,
                "error": "timeout",
            },
            "public_data": {},
            "cv_comparison": {},
        }
    except Exception as exc:
        return {
            "platform": "portfolio",
            "submitted_url": raw,
            "normalized_identifier": domain,
            "verification_status": "Verification Unavailable",
            "status_detail": f"Could not reach portfolio URL: {exc}",
            "identity_disclaimer": IDENTITY_DISCLAIMER,
            "technical_check": {
                "url_valid": True,
                "reachable": False,
                "error": str(exc),
            },
            "public_data": {},
            "cv_comparison": {},
        }

    if response.status_code >= 400:
        return {
            "platform": "portfolio",
            "submitted_url": final_url,
            "normalized_identifier": domain,
            "verification_status": "Verification Unavailable",
            "status_detail": f"Portfolio URL returned HTTP {response.status_code}.",
            "identity_disclaimer": IDENTITY_DISCLAIMER,
            "technical_check": {
                "url_valid": True,
                "reachable": False,
                "http_status": response.status_code,
                "redirects": redirects,
            },
            "public_data": {},
            "cv_comparison": {},
        }

    content_type = (response.headers.get("content-type") or "").lower()
    if "html" not in content_type and "xml" not in content_type:
        return {
            "platform": "portfolio",
            "submitted_url": final_url,
            "normalized_identifier": domain,
            "verification_status": "URL Valid",
            "status_detail": f"Portfolio URL is reachable (HTTP {response.status_code}, content-type: {content_type or 'unknown'}).",
            "identity_disclaimer": IDENTITY_DISCLAIMER,
            "technical_check": {
                "url_valid": True,
                "reachable": True,
                "http_status": response.status_code,
                "content_type": content_type,
                "redirects": redirects,
            },
            "public_data": {},
            "cv_comparison": {},
        }

    soup = BeautifulSoup(response.text, "html.parser")
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()

    title = soup.title.string.strip() if soup.title and soup.title.string else ""
    meta_desc_tag = soup.find("meta", attrs={"name": re.compile(r"^description$", re.I)})
    meta_description = (
        (meta_desc_tag.get("content") or "").strip() if meta_desc_tag else ""
    )
    headings = [
        h.get_text(" ", strip=True)
        for h in soup.find_all(["h1", "h2"])[:8]
        if h.get_text(" ", strip=True)
    ]
    visible_text = re.sub(r"\s+", " ", soup.get_text(" ", strip=True))[:4000]
    links = [a.get("href", "") for a in soup.find_all("a", href=True)]
    has_github_link = any("github.com/" in href.lower() for href in links)
    has_linkedin_link = any("linkedin.com/" in href.lower() for href in links)

    searchable = " ".join([title, meta_description, " ".join(headings), visible_text])
    cv_name = (cv_data.get("full_name") or "").strip()
    cv_name_tokens = _name_tokens(cv_name)
    text_lower = searchable.lower()
    name_found_in_page = bool(cv_name_tokens) and all(
        tok in text_lower for tok in cv_name_tokens
    )

    comparison = _compare_with_cv(
        cv_data=cv_data,
        candidate_name=cv_name if name_found_in_page else title,
        searchable_text=searchable,
    )
    comparison["name_found_on_page"] = name_found_in_page

    if not comparison["cv_has_data"]:
        status_label = "Public Information Available"
        detail = (
            f"Portfolio URL is publicly reachable (HTTP {response.status_code}) and public metadata was retrieved."
        )
    elif name_found_in_page or comparison["matched_skills"] or comparison["matched_projects"]:
        status_label = "Partially Matched"
        detail = (
            f"Portfolio is publicly reachable and matches CV details "
            f"({len(comparison['matched_skills'])} skills, {len(comparison['matched_projects'])} projects)."
        )
    elif len(visible_text) > 80 and comparison["cv_skill_count"] > 0:
        status_label = "Possible Mismatch"
        detail = (
            "Portfolio page is reachable, but none of your CV name tokens, skills, or projects were found in its public content."
        )
    else:
        status_label = "Public Information Available"
        detail = "Portfolio page is publicly reachable; limited public text was available for comparison."

    return {
        "platform": "portfolio",
        "submitted_url": final_url,
        "normalized_identifier": domain,
        "verification_status": status_label,
        "status_detail": detail,
        "identity_disclaimer": IDENTITY_DISCLAIMER,
        "technical_check": {
            "url_valid": True,
            "reachable": True,
            "http_status": response.status_code,
            "content_type": content_type,
            "redirects": redirects,
        },
        "public_data": {
            "title": title[:200],
            "description": meta_description[:400],
            "headings": headings[:6],
            "has_github_link": has_github_link,
            "has_linkedin_link": has_linkedin_link,
            "text_excerpt": visible_text[:500],
        },
        "cv_comparison": comparison,
    }
