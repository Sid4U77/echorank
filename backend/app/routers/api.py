"""EchoRank API: state, profile, plan, suggest, check, weekly, sample."""
import json
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import asc
from sqlalchemy.orm import Session

from app.assistant import (
    ask_assistant,
    demo_answer,
    demo_suggestions,
    suggest_questions_live,
)
from app.config import settings
from app.db import get_db
from app.mention import is_mentioned, normalize
from app.models import Profile, Question, Result, Run
from app.schemas import (
    CheckOut,
    CompetitorRateOut,
    LatestResultOut,
    PlanOut,
    ProfileOut,
    RunOut,
    SaveProfileIn,
    SetPlanIn,
    StateOut,
    SuggestIn,
    WeeklyOut,
)

router = APIRouter(prefix="/api")

PLANS = {
    "starter": {"name": "Starter", "questions": 10, "price": 29},
    "growth": {"name": "Growth", "questions": 25, "price": 79},
    "scale": {"name": "Scale", "questions": 50, "price": 149},
}
PLAN_IDS = ("starter", "growth", "scale")

SAMPLE_PROFILE = {
    "business_name": "Maple Street Bakery",
    "descriptor": "Bakery and café in Vancouver, BC",
    "competitors": ["Crust & Crumb Bakery", "Flour Power Bakery"],
    "questions": [
        "What's the best bakery in Vancouver for a wedding cake?",
        "Where can I get fresh sourdough bread near downtown Vancouver?",
        "What is the best café in Vancouver for breakfast pastries?",
        "Which bakery in Vancouver has the best croissants?",
        "Where should I order a custom birthday cake in Vancouver?",
    ],
}


def _parse_json_list(raw: str) -> list[str]:
    try:
        value = json.loads(raw)
        return [x for x in value if isinstance(x, str)] if isinstance(value, list) else []
    except (ValueError, TypeError):
        return []


def _load_profile(db: Session) -> Profile | None:
    return db.query(Profile).filter(Profile.id == 1).first()


def _competitor_rates(db: Session, run: Run, competitors: list[str]) -> list[CompetitorRateOut]:
    results = db.query(Result).filter(Result.run_id == run.id).all()
    answered = [r for r in results if not r.error]
    rates = []
    for name in competitors:
        rate = 0
        if answered:
            hits = sum(
                1 for r in answered if name in _parse_json_list(r.competitors_mentioned)
            )
            rate = round((hits / len(answered)) * 100)
        rates.append(CompetitorRateOut(name=name, rate=rate))
    return rates


def _run_out(db: Session, run: Run, competitors: list[str]) -> RunOut:
    return RunOut(
        id=run.id,
        date=(run.finished_at or run.started_at).isoformat(),
        score=run.visibility_score or 0,
        mentioned=run.mentioned_count,
        total=run.total_questions,
        trigger=run.trigger_source,
        mode=run.mode,
        competitorRates=_competitor_rates(db, run, competitors),
    )


@router.get("/state", response_model=StateOut)
def get_state(db: Session = Depends(get_db)):
    profile = _load_profile(db)
    questions = (
        db.query(Question).order_by(asc(Question.sort), asc(Question.id)).all()
    )
    runs = (
        db.query(Run)
        .filter(Run.status == "done")
        .order_by(asc(Run.id))
        .all()
    )
    competitors = _parse_json_list(profile.competitors) if profile else []

    latest_results: list[LatestResultOut] = []
    if runs:
        latest = runs[-1]
        for r in (
            db.query(Result)
            .filter(Result.run_id == latest.id)
            .order_by(asc(Result.id))
            .all()
        ):
            latest_results.append(
                LatestResultOut(
                    question=r.question_text,
                    answer=r.answer_text,
                    mentioned=r.business_mentioned == 1,
                    competitorsMentioned=_parse_json_list(r.competitors_mentioned),
                    error=r.error,
                )
            )

    return StateOut(
        profile=(
            ProfileOut(
                businessName=profile.business_name,
                descriptor=profile.descriptor,
                competitors=competitors,
                plan=profile.plan,
                isSample=profile.is_sample,
            )
            if profile
            else None
        ),
        questions=[q.text for q in questions],
        plans=[PlanOut(id=pid, **info) for pid, info in PLANS.items()],
        runs=[_run_out(db, run, competitors) for run in runs],
        latestResults=latest_results,
        assistantMode=settings.assistant_mode,
    )


@router.post("/profile", response_model=dict)
def save_profile(payload: SaveProfileIn, db: Session = Depends(get_db)):
    business = payload.businessName.strip()
    descriptor = payload.descriptor.strip()
    competitors = list(dict.fromkeys(c.strip() for c in payload.competitors if c.strip()))
    competitors = [c for c in competitors if normalize(c) != normalize(business)]
    questions = [q.strip() for q in payload.questions if q.strip()]
    if not business:
        raise HTTPException(status_code=422, detail="Enter your business name.")
    if not questions:
        raise HTTPException(status_code=422, detail="Add at least one customer question.")
    for q in questions:
        if len(q) < 3:
            raise HTTPException(status_code=422, detail="Each question needs a few words.")
        if len(q) > 300:
            raise HTTPException(status_code=422, detail="Each question must be under 300 characters.")
    existing = _load_profile(db)
    plan = existing.plan if existing else "starter"
    limit = PLANS[plan]["questions"]
    if len(questions) > limit:
        raise HTTPException(
            status_code=422,
            detail=(
                f"Your {PLANS[plan]['name']} plan tracks up to {limit} questions. "
                f"Remove {len(questions) - limit} or upgrade your plan."
            ),
        )
    values = {
        "id": 1,
        "business_name": business,
        "descriptor": descriptor,
        "competitors": json.dumps(competitors),
        "plan": plan,
        "is_sample": False,
    }
    if existing:
        for key, value in values.items():
            setattr(existing, key, value)
        existing.updated_at = datetime.utcnow()
    else:
        db.add(Profile(**values))
    db.query(Question).delete()
    for i, text in enumerate(questions):
        db.add(Question(text=text, sort=i))
    db.commit()
    return {"ok": True}


@router.post("/plan", response_model=dict)
def set_plan(payload: SetPlanIn, db: Session = Depends(get_db)):
    if payload.plan not in PLAN_IDS:
        raise HTTPException(status_code=422, detail="Unknown plan.")
    profile = _load_profile(db)
    if not profile:
        raise HTTPException(status_code=422, detail="Set up your business before choosing a plan.")
    count = db.query(Question).count()
    limit = PLANS[payload.plan]["questions"]
    if count > limit:
        raise HTTPException(
            status_code=422,
            detail=(
                f"You track {count} questions, but {PLANS[payload.plan]['name']} allows "
                f"{limit}. Remove {count - limit} questions first."
            ),
        )
    profile.plan = payload.plan
    profile.updated_at = datetime.utcnow()
    db.commit()
    return {"ok": True, "plan": payload.plan}


@router.post("/suggest", response_model=dict)
def suggest_questions(payload: SuggestIn, db: Session = Depends(get_db)):
    business = payload.businessName.strip()
    descriptor = payload.descriptor.strip()
    if not business:
        raise HTTPException(status_code=422, detail="Enter your business name first.")
    if settings.assistant_mode == "live":
        try:
            questions = suggest_questions_live(business, descriptor)
        except Exception:
            raise HTTPException(
                status_code=502, detail="The assistant didn't return suggestions. Try again."
            )
    else:
        questions = demo_suggestions(descriptor)
    cleaned = [q for q in questions if len(q) >= 8 and not is_mentioned(business, q)]
    return {"questions": cleaned[:10], "mode": settings.assistant_mode}


def perform_check(db: Session, trigger: str) -> CheckOut:
    profile = _load_profile(db)
    if not profile:
        raise HTTPException(status_code=422, detail="Set up your business first, then run a check.")
    questions = (
        db.query(Question).order_by(asc(Question.sort), asc(Question.id)).all()
    )
    if not questions:
        raise HTTPException(
            status_code=422, detail="Add at least one customer question before running a check."
        )
    competitors = _parse_json_list(profile.competitors)
    mode = settings.assistant_mode

    run = Run(
        trigger_source=trigger,
        business_name=profile.business_name,
        total_questions=len(questions),
        status="running",
        mode=mode,
    )
    db.add(run)
    db.commit()
    db.refresh(run)

    outcomes = []
    for q in questions:
        try:
            if mode == "live":
                answer = ask_assistant(q.text)
            else:
                answer = demo_answer(q.text, profile.business_name, competitors)
            outcomes.append(
                {
                    "question_text": q.text,
                    "answer_text": answer,
                    "business_mentioned": 1 if is_mentioned(profile.business_name, answer) else 0,
                    "competitors_mentioned": json.dumps(
                        [c for c in competitors if is_mentioned(c, answer)]
                    ),
                    "error": None,
                }
            )
        except Exception:
            outcomes.append(
                {
                    "question_text": q.text,
                    "answer_text": "",
                    "business_mentioned": 0,
                    "competitors_mentioned": "[]",
                    "error": "The assistant didn't answer this question. Run the check again to retry.",
                }
            )

    answered = [o for o in outcomes if not o["error"]]
    mentioned = sum(o["business_mentioned"] for o in answered)
    score = round((mentioned / len(answered)) * 100) if answered else 0

    for o in outcomes:
        db.add(Result(run_id=run.id, **o))
    run.status = "done" if answered else "failed"
    run.finished_at = datetime.utcnow()
    run.mentioned_count = mentioned
    run.total_questions = len(answered)
    run.visibility_score = score if answered else None
    db.commit()

    if not answered:
        raise HTTPException(
            status_code=502,
            detail="The AI assistant didn't answer any questions. Please try again in a moment.",
        )
    return CheckOut(
        runId=run.id, score=score, mentioned=mentioned, total=len(answered), mode=mode
    )


@router.post("/check", response_model=CheckOut)
def run_check(db: Session = Depends(get_db)):
    return perform_check(db, "manual")


@router.post("/weekly-check", response_model=WeeklyOut)
def weekly_check(db: Session = Depends(get_db)):
    profile = _load_profile(db)
    if not profile:
        return WeeklyOut(ran=False, reason="No business set up yet.", score=None)
    if db.query(Question).count() == 0:
        return WeeklyOut(ran=False, reason="No tracked questions.", score=None)
    last = (
        db.query(Run)
        .filter(Run.status == "done")
        .order_by(Run.id.desc())
        .first()
    )
    if last:
        finished = last.finished_at or last.started_at
        if finished and datetime.utcnow() - finished < timedelta(days=3):
            return WeeklyOut(
                ran=False, reason="A check ran within the last 3 days.", score=None
            )
    result = perform_check(db, "weekly")
    return WeeklyOut(ran=True, reason="Weekly check complete.", score=result.score)


@router.post("/sample", response_model=dict)
def load_sample(db: Session = Depends(get_db)):
    """Load clearly-labelled sample data and run one demo check."""
    db.query(Result).delete()
    db.query(Run).delete()
    db.query(Question).delete()
    db.query(Profile).delete()
    profile = Profile(
        id=1,
        business_name=SAMPLE_PROFILE["business_name"],
        descriptor=SAMPLE_PROFILE["descriptor"],
        competitors=json.dumps(SAMPLE_PROFILE["competitors"]),
        plan="starter",
        is_sample=True,
    )
    db.add(profile)
    for i, text in enumerate(SAMPLE_PROFILE["questions"]):
        db.add(Question(text=text, sort=i))
    db.commit()
    result = perform_check(db, "manual")
    return {"ok": True, "sample": True, "runId": result.runId, "score": result.score}


@router.delete("/state", response_model=dict)
def clear_state(db: Session = Depends(get_db)):
    db.query(Result).delete()
    db.query(Run).delete()
    db.query(Question).delete()
    db.query(Profile).delete()
    db.commit()
    return {"ok": True}
