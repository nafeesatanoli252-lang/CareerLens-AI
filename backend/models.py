
from sqlalchemy import Column, Integer, String, Float, ForeignKey, Text
from database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    email = Column(String, unique=True)


class CVSkill(Base):
    __tablename__ = "cv_skills"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    skill_name = Column(String)


class JobRole(Base):
    __tablename__ = "job_roles"

    id = Column(Integer, primary_key=True, index=True)
    role_name = Column(String)
    required_skills = Column(Text)



class ProfessionalProfile(Base):
    __tablename__ = "professional_profiles"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    job_title = Column(String)
    skills = Column(Text)
    experience = Column(String)

    linkedin_url = Column(String, nullable=True)
    education = Column(Text, nullable=True)
    projects = Column(Text, nullable=True)

    profile_type = Column(String, default="Synthetic")
    verification_status = Column(
        String, default="Unverified"
    )



class SkillTest(Base):
    __tablename__ = "skill_tests"

    id = Column(Integer, primary_key=True, index=True)
    skill_name = Column(String)
    question = Column(Text)


class SkillScore(Base):
    __tablename__ = "skill_scores"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    skill_name = Column(String)
    score = Column(Float)


class CVSample(Base):
    __tablename__ = "cv_samples"

    id = Column(Integer, primary_key=True, index=True)
    source_id = Column(String, unique=True, index=True)
    domain = Column(String)
    education = Column(Text)
    skills_and_achievements = Column(Text)
    experience = Column(Text)
    job_type = Column(String)
    annotator_1 = Column(String)
    annotator_2 = Column(String)
    source = Column(String, default="CareerCorpus")
    extracted_skills = Column(Text, nullable=True)
    extraction_status = Column(String, default="Pending")


class UserSkillRating(Base):
    __tablename__ = "user_skill_ratings"

    id = Column(Integer, primary_key=True, index=True)
    
    skill_name = Column(String)
    self_rating = Column(Integer)  # Rating from 1 to 5


class SkillTestAttempt(Base):
    __tablename__ = "skill_test_attempts"

    id = Column(Integer, primary_key=True, index=True)
    
    skill_name = Column(String)
    total_questions = Column(Integer)
    correct_answers = Column(Integer)
    test_score = Column(Float)
    status = Column(String, default="Completed")


class SkillTestQuestion(Base):
    __tablename__ = "skill_test_questions"

    id = Column(Integer, primary_key=True, index=True)
    test_id = Column(String, index=True)
    skill_name = Column(String)
    question = Column(Text)
    options = Column(Text)
    correct_answer = Column(String)
    explanation = Column(Text)


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(Integer, primary_key=True)
    full_name = Column(String, default="")
    email = Column(String, default="")
    phone = Column(String, default="")
    location = Column(String, default="")
    linkedin_url = Column(String, default="")
    github_url = Column(String, default="")
    portfolio_url = Column(String, default="")
    education = Column(Text, default="[]")
    experience = Column(Text, default="[]")
    technical_skills = Column(Text, default="[]")
    soft_skills = Column(Text, default="[]")
    projects = Column(Text, default="[]")


class ProfileCVSnapshot(Base):
    __tablename__ = "profile_cv_snapshots"

    id = Column(Integer, primary_key=True)
    extracted_data = Column(Text, default="{}")
    manual_fields = Column(Text, default="[]")