-- Phase 5D: Spaced-Repetition Doubt Queue
-- Idempotent migration for Supabase PostgreSQL.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.doubt_queue (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id text NOT NULL,
    org_id text,
    batch_id text,
    question_id text NOT NULL,
    exam text NOT NULL,
    subject text,
    chapter text,
    source text NOT NULL DEFAULT 'manual',
    note text,
    status text NOT NULL DEFAULT 'active',
    repetitions int NOT NULL DEFAULT 0,
    interval_days int NOT NULL DEFAULT 1,
    ease_factor double precision NOT NULL DEFAULT 2.5,
    next_review_at timestamptz NOT NULL DEFAULT now(),
    last_reviewed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (student_id, question_id)
);

ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid();
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS student_id text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS org_id text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS batch_id text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS question_id text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS exam text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS subject text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS chapter text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'manual';
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS note text;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'active';
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS repetitions int NOT NULL DEFAULT 0;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS interval_days int NOT NULL DEFAULT 1;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS ease_factor double precision NOT NULL DEFAULT 2.5;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS next_review_at timestamptz NOT NULL DEFAULT now();
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS last_reviewed_at timestamptz;
ALTER TABLE public.doubt_queue ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_doubt_queue_due
    ON public.doubt_queue (student_id, status, next_review_at ASC);
