from __future__ import annotations

from datetime import datetime
from typing import Any
from pydantic import BaseModel, Field, field_validator


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    full_name: str = Field(..., min_length=2, max_length=200)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if "@" not in cleaned or "." not in cleaned.split("@", 1)[-1]:
            raise ValueError("Please enter a valid email address.")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if len(cleaned) < 2:
            raise ValueError("Full name must be at least 2 characters.")
        return cleaned


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=255)
    password: str = Field(..., min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def normalize_email(cls, v: str) -> str:
        return v.strip().lower()


class UserResponse(BaseModel):
    id: int
    email: str
    full_name: str
    created_at: datetime


class AuthResponse(BaseModel):
    token: str
    user: UserResponse


class ExtractedCVDataUpdate(BaseModel):
    full_name: str = Field(default="", max_length=200)
    email: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=60)
    summary: str = Field(default="", max_length=4000)
    skills: list[str] = Field(default_factory=list, max_length=100)
    education: list[str] = Field(default_factory=list, max_length=50)
    experience: list[str] = Field(default_factory=list, max_length=50)
    projects: list[str] = Field(default_factory=list, max_length=50)
    certifications: list[str] = Field(default_factory=list, max_length=50)
    sync_to_profile: bool = True


class CareerProfileUpdate(BaseModel):
    full_name: str = Field(default="", max_length=200)
    email: str = Field(default="", max_length=255)
    phone: str = Field(default="", max_length=60)
    headline: str = Field(default="", max_length=255)
    location: str = Field(default="", max_length=200)
    target_role: str = Field(default="", max_length=200)
    summary: str = Field(default="", max_length=4000)
    skills: list[str] = Field(default_factory=list, max_length=100)
    education: list[str] = Field(default_factory=list, max_length=50)
    experience: list[str] = Field(default_factory=list, max_length=50)
    projects: list[str] = Field(default_factory=list, max_length=50)
    certifications: list[str] = Field(default_factory=list, max_length=50)


class CVAnalyzeRequest(BaseModel):
    extracted_text: str = Field(..., min_length=1)
    cv_id: int | None = None


class GitHubVerifyRequest(BaseModel):
    url_or_username: str = Field(..., min_length=1, max_length=300)


class LinkedInVerifyRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=500)


class LinkedInConfirmRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=500)
    confirmed: bool = True
    confirmation_note: str = Field(default="", max_length=1000)


class PortfolioVerifyRequest(BaseModel):
    url: str = Field(..., min_length=1, max_length=500)


class VerificationPayload(BaseModel):
    id: int
    platform: str
    submitted_url: str
    normalized_identifier: str
    verification_status: str
    status_detail: str
    identity_disclaimer: str
    technical_check: dict[str, Any]
    public_data: dict[str, Any]
    cv_comparison: dict[str, Any]
    user_confirmed: bool
    user_confirmation_note: str
    checked_at: datetime
