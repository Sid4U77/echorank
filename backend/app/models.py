"""Database tables.

Mirrors the original app's schema: one profile row (id=1), ordered
tracked questions, one run row per check plus one result row per question
per run. Question text is snapshotted into each result, so editing
questions never rewrites past runs.
"""
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.sql import func

from app.db import Base


class Profile(Base):
    __tablename__ = "profile"

    id = Column(Integer, primary_key=True)
    business_name = Column(String(120), nullable=False)
    descriptor = Column(String(200), nullable=False, default="")
    # JSON array of competitor names
    competitors = Column(Text, nullable=False, default="[]")
    plan = Column(String(20), nullable=False, default="starter")
    # True when the profile came from POST /api/sample.
    is_sample = Column(Boolean, nullable=False, default=False)
    updated_at = Column(DateTime, nullable=False, server_default=func.now())


class Question(Base):
    __tablename__ = "questions"

    id = Column(Integer, primary_key=True, autoincrement=True)
    text = Column(Text, nullable=False)
    sort = Column(Integer, nullable=False, default=0)


class Run(Base):
    __tablename__ = "runs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    started_at = Column(DateTime, nullable=False, server_default=func.now())
    finished_at = Column(DateTime, nullable=True)
    status = Column(String(20), nullable=False, default="running")
    trigger_source = Column(String(20), nullable=False, default="manual")
    business_name = Column(String(120), nullable=False, default="")
    total_questions = Column(Integer, nullable=False, default=0)
    mentioned_count = Column(Integer, nullable=False, default=0)
    visibility_score = Column(Integer, nullable=True)
    # "live" (real assistant answer) or "demo" (labelled demo answers).
    mode = Column(String(20), nullable=False, default="demo")


class Result(Base):
    __tablename__ = "results"

    id = Column(Integer, primary_key=True, autoincrement=True)
    run_id = Column(Integer, ForeignKey("runs.id"), nullable=False)
    question_text = Column(Text, nullable=False)
    answer_text = Column(Text, nullable=False, default="")
    business_mentioned = Column(Integer, nullable=False, default=0)
    # JSON array of competitor names found in the answer
    competitors_mentioned = Column(Text, nullable=False, default="[]")
    error = Column(Text, nullable=True)
