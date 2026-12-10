# EchoRank — standalone stack

AI search visibility tracker: a business enters its name, competitors and up
to 10 customer questions (more on higher plans). The app asks an AI
assistant those questions weekly and reports whether the business is
mentioned — visibility score /100, trend chart, competitor comparison with
share of voice, and the full answer text.

This is the **standalone, deployable** implementation of EchoRank
(Next.js + FastAPI + Postgres). It is real code on disk — not a hosted
deployment. Run it with Docker Compose or locally (instructions below).

## Honesty: which assistant answers, and demo mode

EchoRank asks **one** AI assistant — the one configured for this
deployment. It does **not** claim to query ChatGPT, Gemini, Perplexity or
any other named assistant, and the UI never names one.

- If `OPENAI_API_KEY` is set, checks call that provider's chat API with a
  neutral system prompt. The business and competitor names are never put
  in the prompt, so mentions are earned, not planted. The UI labels
  results "from the AI assistant".
- If no key is configured, the app runs in **demo mode**: checks use a
  clearly-labelled local demo answer generator. Demo results are badged
  **"Demo — not a real AI check"** everywhere they appear (score card,
  answers list, history), and the score is computed from those demo
  answers by the same deterministic mention-matching. **Demo results must
  never be presented as real checks.**

Mention detection is deterministic string matching on the stored answer
text: case-insensitive, punctuation-normalised, ignoring legal suffixes
(Inc / Ltd / LLC / Corp / Co / Company / Limited). The full answer text is
stored per question per run so anyone can read exactly what was said and
verify the match.

## What is in here

```
echorank-stack/
├── frontend/            Next.js 14 (App Router) + Tailwind
│   ├── app/             Overview / Setup / Pricing tabs (single-page app)
│   ├── components/      EchoGauge, TrendChart, CompareRow
│   └── lib/             Typed API client + sample data
├── backend/             Python FastAPI
│   ├── app/
│   │   ├── main.py          App entrypoint, /health, CORS, weekly scheduler
│   │   ├── config.py        All settings from env vars
│   │   ├── db.py / models.py  SQLAlchemy engine + profile/questions/runs/results
│   │   ├── mention.py       Deterministic mention matching (ported logic)
│   │   ├── assistant.py     Live assistant call, or labelled demo generator
│   │   ├── schemas.py       Pydantic request/response models
│   │   └── routers/api.py   state, profile, plan, suggest, check, weekly, sample
│   ├── db/migrations/001_init.sql   Postgres schema
│   └── tests/test_api.py    Smoke tests for the core flows end-to-end
├── docker-compose.yml   Postgres + backend + frontend
├── .env.example         Every env var, with defaults
└── README.md            This file
```

## Quick start (Docker Compose)

```bash
cp .env.example .env
# Edit .env only if you want live checks: set OPENAI_API_KEY.
# Without it the app runs in labelled demo mode — no key required.
docker compose up --build
```

- Frontend: http://localhost:3000
- Backend API + docs: http://localhost:8000 and http://localhost:8000/docs
- Postgres: localhost:5432 (user/password/db: `echorank`)

The app starts empty — no business is seeded and no fake history is
invented. Click **Load sample data** on the Overview tab to try it with
clearly-labelled sample data, or go to Setup and enter your own business.

## Run locally (without Docker)

Backend:

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
# Postgres via docker compose `db` service, or any Postgres; for a
# key-free local run SQLite works too:
export DATABASE_URL="sqlite:///./echorank.db"
uvicorn app.main:app --reload --port 8000
```

Frontend:

```bash
cd frontend
cp .env.example .env.local   # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev                  # http://localhost:3000
```

## Environment variables

| Variable | Required | What it does |
|---|---|---|
| `DATABASE_URL` | Yes (compose sets it) | Postgres connection string. SQLite (`sqlite:///./echorank.db`) also works for local runs. |
| `OPENAI_API_KEY` | No | When set, checks ask the configured AI assistant. When empty, checks run in labelled demo mode. |
| `OPENAI_MODEL` | No | Model name for live checks (default `gpt-4o-mini`). |
| `OPENAI_BASE_URL` | No | Override the chat-completions endpoint (default `https://api.openai.com/v1`). |
| `CORS_ORIGINS` | No | Comma-separated allowed origins (default `http://localhost:3000`). |
| `ENABLE_WEEKLY_JOB` | No | `true` (default) runs the weekly check Mondays ~10:58 America/Edmonton. Set `false` to disable. |
| `WEEKLY_TIME` | No | Weekly check time `HH:MM` (default `10:58`). |
| `WEEKLY_TIMEZONE` | No | IANA timezone for the weekly job (default `America/Edmonton`). |

## Pricing

| Plan | Price | Tracked questions |
|---|---|---|
| Starter | $29/month | 10 |
| Growth | $79/month | 25 |
| Scale | $149/month | 50 |

**Billing is not connected.** Switching plans in the app takes effect
immediately and costs nothing for now. A plan cannot be downgraded below
the number of questions currently tracked — remove questions first.

## How checks work

1. **Setup** — business name (matched exactly as customers would see it),
   an optional "what you do, and where" descriptor (used only to suggest
   questions), up to 10 competitors, and customer questions (don't put your
   own name in them).
2. **Run check now** — asks the assistant every tracked question, stores
   the full answer, and records whether your business and each competitor
   were mentioned. Visibility score = % of answered questions mentioning
   your business.
3. **Weekly check** — every Monday ~10:58 America/Edmonton (MST/MDT) the
   backend re-asks all questions, unless a check already ran in the last
   3 days. `POST /api/weekly-check` does the same on demand with the same
   guard.
4. **Overview** — score gauge with change since the previous check, trend
   chart (you vs each competitor), competitor comparison with share of
   voice (a business's mentions as a share of all mentions), the full
   answer text per question with your name and competitors highlighted,
   and check history.

Editing questions or competitors never rewrites past runs — the question
text is snapshotted into each result.

## API

| Method & path | What it does |
|---|---|
| `GET /health` | Service status, assistant mode (`live` / `demo`), database, next weekly run |
| `GET /api/state` | Profile, questions, plans, runs, latest run's answers |
| `POST /api/profile` | Save business, descriptor, competitors, questions (plan limit enforced) |
| `POST /api/plan` | Switch plan (billing not connected — free) |
| `POST /api/suggest` | Suggest customer questions (never names your business) |
| `POST /api/check` | Run a check now |
| `POST /api/weekly-check` | Weekly check with the 3-day guard |
| `POST /api/sample` | Load clearly-labelled sample data + one demo check |
| `DELETE /api/state` | Clear everything (profile, questions, runs, results) |

## Tests

```bash
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python -m pytest tests/ -v
```

The tests run the core flows end-to-end against a temporary SQLite
database in demo mode: save profile + competitors + questions, run a
check, verify the visibility score and competitor rates, verify the
weekly-check 3-day guard, plan limits, and the question suggester.
