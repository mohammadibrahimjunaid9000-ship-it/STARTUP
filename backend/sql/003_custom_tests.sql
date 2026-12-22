-- Phase 5C: Custom Mock Test Assembly Engine
-- Idempotent migration for Supabase PostgreSQL.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.custom_tests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    created_by text NOT NULL,
    org_id text,
    batch_id text,
    title text NOT NULL,
    exam text NOT NULL,
    config_json jsonb NOT NULL DEFAULT '{}'::jsonb,
    question_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
    duration_minutes int NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS id uuid DEFAULT gen_random_uuid();
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS created_by text;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS org_id text;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS batch_id text;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS title text;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS exam text;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS config_json jsonb NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS question_ids jsonb NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS duration_minutes int;
ALTER TABLE public.custom_tests ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS idx_custom_tests_created_by_created_at
    ON public.custom_tests (created_by, created_at DESC);
