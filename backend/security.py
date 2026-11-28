from __future__ import annotations

import hashlib
import hmac
import ipaddress
import secrets
import socket
from datetime import datetime, timedelta, timezone
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy import select
from sqlalchemy.orm import Session

from config import AUTH_TOKEN_TTL_HOURS
from database import get_db
from models import AuthToken, User

PBKDF2_ITERATIONS = 200_000
bearer_scheme = HTTPBearer(auto_error=False)

BLOCKED_HOSTNAMES = {
    "localhost",
    "localhost.localdomain",
    "ip6-localhost",
    "ip6-loopback",
    "metadata.google.internal",
}


class UnsafeURLError(ValueError):
    """Raised when a URL fails syntax or SSRF validation."""


def hash_password(password: str) -> str:
    salt = secrets.token_hex(16)
    digest = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        PBKDF2_ITERATIONS,
    ).hex()
    return f"pbkdf2_sha256${PBKDF2_ITERATIONS}${salt}${digest}"


def verify_password(password: str, stored_hash: str) -> bool:
    try:
        scheme, iter_str, salt, expected = stored_hash.split("$", 3)
        if scheme != "pbkdf2_sha256":
            return False
        iterations = int(iter_str)
    except ValueError:
        return False

    actual = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt.encode("utf-8"),
        iterations,
    ).hex()
    return hmac.compare_digest(actual, expected)


def hash_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()


def create_user_token(db: Session, user: User) -> str:
    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(hours=AUTH_TOKEN_TTL_HOURS)
    db.add(
        AuthToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=expires_at,
        )
    )
    db.commit()
    return raw_token


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    token_digest = hash_token(credentials.credentials)
    token_row = db.scalar(select(AuthToken).where(AuthToken.token_hash == token_digest))
    if not token_row:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session token.",
        )

    if _as_utc(token_row.expires_at) <= datetime.now(timezone.utc):
        db.delete(token_row)
        db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired. Please log in again.",
        )

    user = db.get(User, token_row.user_id)
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found.",
        )
    return user


def _validate_ip_address(ip_str: str) -> None:
    ip_obj = ipaddress.ip_address(ip_str)
    if (
        ip_obj.is_private
        or ip_obj.is_loopback
        or ip_obj.is_link_local
        or ip_obj.is_multicast
        or ip_obj.is_reserved
        or ip_obj.is_unspecified
        or not ip_obj.is_global
    ):
        raise UnsafeURLError(f"Access to private or non-public network address ({ip_str}) is blocked.")


def validate_public_url(raw_url: str, resolve_dns: bool = True) -> str:
    """Validate URL syntax and enforce SSRF protection against private/internal hosts."""
    candidate = (raw_url or "").strip()
    if not candidate:
        raise UnsafeURLError("URL cannot be empty.")
    if len(candidate) > 500:
        raise UnsafeURLError("URL exceeds maximum length of 500 characters.")

    parsed = urlparse(candidate)
    if parsed.scheme.lower() not in ("http", "https"):
        raise UnsafeURLError("Only http and https URLs are allowed.")
    if parsed.username or parsed.password:
        raise UnsafeURLError("Embedded credentials in URLs are not allowed.")

    hostname = (parsed.hostname or "").strip().lower().rstrip(".")
    if not hostname:
        raise UnsafeURLError("URL must include a valid hostname.")

    if hostname in BLOCKED_HOSTNAMES or hostname.endswith(
        (".local", ".internal", ".localhost", ".localdomain", ".arpa")
    ):
        raise UnsafeURLError("Local or internal hostnames are not allowed.")

    if parsed.port is not None and parsed.port not in (80, 443):
        raise UnsafeURLError("Only standard HTTP (80) and HTTPS (443) ports are allowed.")

    # Check literal IP addresses immediately
    try:
        _validate_ip_address(hostname)
    except ValueError:
        # Not a literal IP; require a dot in public domain names
        if "." not in hostname:
            raise UnsafeURLError("Hostname must be a valid public domain name.")

    if resolve_dns:
        port = parsed.port or (443 if parsed.scheme.lower() == "https" else 80)
        try:
            addr_info = socket.getaddrinfo(hostname, port, type=socket.SOCK_STREAM)
        except socket.gaierror as exc:
            raise UnsafeURLError(f"Domain could not be resolved: {hostname}") from exc

        if not addr_info:
            raise UnsafeURLError(f"No public IP addresses resolved for {hostname}.")

        for entry in addr_info:
            ip_str = entry[4][0]
            _validate_ip_address(ip_str)

    return candidate


def safe_http_get(
    url: str,
    *,
    headers: dict[str, str] | None = None,
    timeout: float = 8.0,
    max_redirects: int = 3,
    max_bytes: int = 1_000_000,
) -> tuple[httpx.Response, str, list[str]]:
    """
    Perform a safe HTTP GET with SSRF validation on the initial URL and every redirect hop,
    strict timeout, and response size cap.
    """
    current_url = validate_public_url(url, resolve_dns=True)
    redirect_chain: list[str] = []

    req_headers = {
        "User-Agent": "CareerLens-AI-Verifier/1.0 (+https://careerlens.local)",
        "Accept": "text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8",
    }
    if headers:
        req_headers.update(headers)

    with httpx.Client(timeout=timeout, follow_redirects=False) as client:
        for _ in range(max_redirects + 1):
            response = client.get(current_url, headers=req_headers)
            if response.status_code in (301, 302, 303, 307, 308):
                location = response.headers.get("location")
                if not location:
                    break
                next_url = urljoin(current_url, location)
                validate_public_url(next_url, resolve_dns=True)
                redirect_chain.append(next_url)
                current_url = next_url
                continue

            if len(response.content) > max_bytes:
                raise ValueError(f"Response exceeded maximum allowed size ({max_bytes} bytes).")
            return response, current_url, redirect_chain

    raise ValueError("Too many HTTP redirects.")
