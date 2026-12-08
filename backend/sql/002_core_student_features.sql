-- Phase 5A: Core Student Features (Test Attempts & Question Bookmarks)
-- Idempotent migration for Supabase PostgreSQL.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.test_attempts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id text NOT NULL,
    org_id text,
    batch_id text,
    exam text NOT NULL,
    mode text NOT NULL,
    year int,
    shift text,
    subject text,
    chapter text,
    total_questions int NOT NULL,
    attempted int NOT NULL,
    correct int NOT NULL,
    incorrect int NOT NULL,
    total_score numeric NOT NULL,
    duration_seconds int,
    details_json jsonb NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_test_attempts_student_created
    ON public.test_attempts (student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.question_bookmarks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id text NOT NULL,
    org_id text,
    question_id text NOT NULL,
    exam text NOT NULL,
    note text,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (student_id, question_id)
);

CREATE INDEX IF NOT EXISTS idx_question_bookmarks_student_created
    ON public.question_bookmarks (student_id, created_at DESC);
