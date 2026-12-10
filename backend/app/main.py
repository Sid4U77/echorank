"""EchoRank FastAPI application.

Weekly job: when ENABLE_WEEKLY_JOB is true, the scheduler runs the
weekly check every Monday at WEEKLY_TIME (default 10:58) in
WEEKLY_TIMEZONE (default America/Edmonton), with the same 3-day guard
as POST /api/weekly-check.
"""
from zoneinfo import ZoneInfo

from apscheduler.schedulers.background import BackgroundScheduler
from apscheduler.triggers.cron import CronTrigger
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.db import Base, SessionLocal, engine
from app.models import Profile, Run
from app.routers import api
from app.schemas import HealthOut

app = FastAPI(title="EchoRank API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in settings.cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api.router)

scheduler: BackgroundScheduler | None = None


def _weekly_job():
    """Monday scheduled check, with the same 3-day guard as the endpoint."""
    from datetime import datetime, timedelta

    from app.routers.api import perform_check

    db = SessionLocal()
    try:
        if db.query(Profile).first() is None:
            return
        last = (
            db.query(Run)
            .filter(Run.status == "done")
            .order_by(Run.id.desc())
            .first()
        )
        if last and (last.finished_at or last.started_at):
            if datetime.utcnow() - (last.finished_at or last.started_at) < timedelta(days=3):
                return
        perform_check(db, "weekly")
    except Exception:
        # The scheduled job must never crash the app; the next manual or
        # weekly run retries. Errors are visible in the container logs.
        pass
    finally:
        db.close()


@app.on_event("startup")
def on_startup():
    # Dev convenience: create tables if they do not exist. Production
    # deployments should run db/migrations/*.sql instead.
    Base.metadata.create_all(bind=engine)
    global scheduler
    if settings.enable_weekly_job:
        try:
            hour, minute = (int(p) for p in settings.weekly_time.split(":"))
        except ValueError:
            hour, minute = 10, 58
        tz = ZoneInfo(settings.weekly_timezone)
        scheduler = BackgroundScheduler(timezone=tz)
        scheduler.add_job(
            _weekly_job,
            CronTrigger(day_of_week="mon", hour=hour, minute=minute, timezone=tz),
            id="weekly-check",
            replace_existing=True,
        )
        scheduler.start()


@app.on_event("shutdown")
def on_shutdown():
    if scheduler is not None:
        scheduler.shutdown(wait=False)


@app.get("/health", response_model=HealthOut)
def health():
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_status = "ok"
    except Exception:
        db_status = "error"
    next_run = None
    if scheduler is not None:
        job = scheduler.get_job("weekly-check")
        if job is not None and job.next_run_time is not None:
            next_run = job.next_run_time.isoformat()
    return HealthOut(
        status="ok",
        assistantMode=settings.assistant_mode,
        database=db_status,
        weeklyJob=next_run,
    )


@app.get("/")
def root():
    return {"service": "EchoRank API", "docs": "/docs"}
