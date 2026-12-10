-- EchoRank schema (Postgres). The backend also creates these tables
-- automatically on startup for local runs; this file is the canonical
-- migration for managed deployments.
CREATE TABLE IF NOT EXISTS profile (
    id INTEGER PRIMARY KEY,
    business_name VARCHAR(120) NOT NULL,
    descriptor VARCHAR(200) NOT NULL DEFAULT '',
    competitors TEXT NOT NULL DEFAULT '[]',
    plan VARCHAR(20) NOT NULL DEFAULT 'starter',
    is_sample BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS questions (
    id SERIAL PRIMARY KEY,
    text TEXT NOT NULL,
    sort INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS runs (
    id SERIAL PRIMARY KEY,
    started_at TIMESTAMP NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMP,
    status VARCHAR(20) NOT NULL DEFAULT 'running',
    trigger_source VARCHAR(20) NOT NULL DEFAULT 'manual',
    business_name VARCHAR(120) NOT NULL DEFAULT '',
    total_questions INTEGER NOT NULL DEFAULT 0,
    mentioned_count INTEGER NOT NULL DEFAULT 0,
    visibility_score INTEGER,
    mode VARCHAR(20) NOT NULL DEFAULT 'demo'
);

CREATE TABLE IF NOT EXISTS results (
    id SERIAL PRIMARY KEY,
    run_id INTEGER NOT NULL REFERENCES runs(id),
    question_text TEXT NOT NULL,
    answer_text TEXT NOT NULL DEFAULT '',
    business_mentioned INTEGER NOT NULL DEFAULT 0,
    competitors_mentioned TEXT NOT NULL DEFAULT '[]',
    error TEXT
);
