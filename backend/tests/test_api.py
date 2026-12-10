"""Smoke tests for the EchoRank core flows end-to-end (demo mode).

Run:  cd backend && python -m pytest tests/ -v
Uses a temporary SQLite database; no API key, no network, no Postgres.
"""
import os
import tempfile

import pytest
from fastapi.testclient import TestClient

_TMP = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_TMP}/test.db"
os.environ["ENABLE_WEEKLY_JOB"] = "false"
os.environ["OPENAI_API_KEY"] = ""

from app.main import app  # noqa: E402


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


def test_health_reports_demo_mode(client):
    r = client.get("/health")
    assert r.status_code == 200
    body = r.json()
    assert body["status"] == "ok"
    assert body["assistantMode"] == "demo"
    assert body["database"] == "ok"


def test_state_starts_empty(client):
    r = client.get("/api/state")
    assert r.status_code == 200
    body = r.json()
    assert body["profile"] is None
    assert body["questions"] == []
    assert body["runs"] == []
    assert [p["id"] for p in body["plans"]] == ["starter", "growth", "scale"]
    assert body["plans"][0]["price"] == 29
    assert body["plans"][1]["price"] == 79
    assert body["plans"][2]["price"] == 149


def test_check_without_profile_fails(client):
    r = client.post("/api/check")
    assert r.status_code == 422


def test_save_profile_and_run_check(client):
    r = client.post(
        "/api/profile",
        json={
            "businessName": "Maple Street Bakery",
            "descriptor": "Bakery and café in Vancouver, BC",
            "competitors": ["Crust & Crumb Bakery", "Flour Power Bakery"],
            "questions": [
                "What's the best bakery in Vancouver for a wedding cake?",
                "Where can I get fresh sourdough bread near downtown Vancouver?",
                "What is the best café in Vancouver for breakfast pastries?",
                "Which bakery in Vancouver has the best croissants?",
                "Where should I order a custom birthday cake in Vancouver?",
            ],
        },
    )
    assert r.status_code == 200, r.text
    assert r.json()["ok"] is True

    r = client.post("/api/check")
    assert r.status_code == 200, r.text
    check = r.json()
    assert check["mode"] == "demo"
    assert check["total"] == 5
    assert 0 <= check["score"] <= 100
    # Score = mentioned / answered * 100, rounded.
    assert check["score"] == round((check["mentioned"] / check["total"]) * 100)

    state = client.get("/api/state").json()
    assert state["profile"]["businessName"] == "Maple Street Bakery"
    assert state["profile"]["competitors"] == [
        "Crust & Crumb Bakery",
        "Flour Power Bakery",
    ]
    assert len(state["runs"]) == 1
    run = state["runs"][0]
    assert run["score"] == check["score"]
    assert run["mentioned"] == check["mentioned"]
    assert run["total"] == 5
    assert run["trigger"] == "manual"
    assert run["mode"] == "demo"
    # Competitor comparison: one rate per competitor, 0-100.
    assert [c["name"] for c in run["competitorRates"]] == [
        "Crust & Crumb Bakery",
        "Flour Power Bakery",
    ]
    assert all(0 <= c["rate"] <= 100 for c in run["competitorRates"])
    # Latest answers: one per question, full text, mention flag matches score.
    assert len(state["latestResults"]) == 5
    assert all(res["answer"] for res in state["latestResults"])
    assert sum(1 for res in state["latestResults"] if res["mentioned"]) == check["mentioned"]


def test_second_run_builds_trend(client):
    r = client.post("/api/check")
    assert r.status_code == 200
    state = client.get("/api/state").json()
    assert len(state["runs"]) == 2
    assert state["runs"][0]["date"] <= state["runs"][1]["date"]


def test_weekly_check_guard_blocks_recent_run(client):
    r = client.post("/api/weekly-check")
    assert r.status_code == 200
    body = r.json()
    assert body["ran"] is False
    assert "3 days" in body["reason"]
    assert body["score"] is None


def test_suggest_questions_demo_mode(client):
    r = client.post(
        "/api/suggest",
        json={
            "businessName": "Maple Street Bakery",
            "descriptor": "Bakery and café in Vancouver, BC",
        },
    )
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["mode"] == "demo"
    assert 1 <= len(body["questions"]) <= 10
    # Suggestions must never name the business itself.
    assert all("Maple Street Bakery" not in q for q in body["questions"])


def test_starter_plan_limit_enforced(client):
    questions = [f"Test question number {i} about bakeries?" for i in range(11)]
    r = client.post(
        "/api/profile",
        json={
            "businessName": "Maple Street Bakery",
            "descriptor": "",
            "competitors": [],
            "questions": questions,
        },
    )
    assert r.status_code == 422
    assert "10" in r.json()["detail"]


def test_plan_upgrade_allows_more_questions_then_downgrade_blocked(client):
    questions = [f"Test question number {i} about bakeries?" for i in range(15)]
    r = client.post("/api/plan", json={"plan": "growth"})
    assert r.status_code == 200, r.text
    r = client.post(
        "/api/profile",
        json={
            "businessName": "Maple Street Bakery",
            "descriptor": "Bakery and café in Vancouver, BC",
            "competitors": ["Crust & Crumb Bakery"],
            "questions": questions,
        },
    )
    assert r.status_code == 200, r.text
    # Downgrading to Starter (10) while tracking 15 must fail.
    r = client.post("/api/plan", json={"plan": "starter"})
    assert r.status_code == 422
    assert "15" in r.json()["detail"]


def test_sample_seed_and_reset(client):
    r = client.post("/api/sample")
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["sample"] is True
    state = client.get("/api/state").json()
    assert state["profile"]["isSample"] is True
    assert state["profile"]["businessName"] == "Maple Street Bakery"
    assert len(state["runs"]) == 1
    assert len(state["latestResults"]) == 5

    r = client.delete("/api/state")
    assert r.status_code == 200
    state = client.get("/api/state").json()
    assert state["profile"] is None
    assert state["questions"] == []
    assert state["runs"] == []
