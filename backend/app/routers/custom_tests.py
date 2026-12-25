"""Endpoints for assembling, listing, and loading custom mock tests."""

import logging
import random
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.db import get_supabase_client
from app.routers.questions import (
    PAGE_SIZE,
    coerce_question_id,
    row_to_question_public,
)
from app.schemas import QuestionPublic

router = APIRouter(tags=["custom_tests"])
logger = logging.getLogger(__name__)

PUBLIC_QUESTION_COLUMNS = (
    "id, exam, year, shift, subject, chapter, topic, difficulty, "
    "question_type, question_latex, options_json, image_url, hint, video_url"
)
QUESTION_BATCH_SIZE = 200

# Official (total_minutes, standard_questions_per_paper) used for legit proportional timing
EXAM_TIMING_BASE: dict[str, tuple[int, int]] = {
    "TG_EAMCET": (180, 160),
    "AP_EAMCET": (180, 160),
    "JEE_MAIN": (180, 75),
    "NEET": (200, 200),
    "JEE_ADVANCED": (180, 54),
}


def compute_legit_duration_minutes(exam: str, question_count: int) -> int:
    """Compute proportional exam duration in minutes from official exam pacing."""
    total_mins, total_qs = EXAM_TIMING_BASE.get(exam.strip().upper(), (180, 90))
    return max(1, round(question_count * (total_mins / total_qs)))


class AssembleCustomTestRequest(BaseModel):
    """Request payload for assembling a custom mock test."""

    student_id: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    exam: str = Field(..., min_length=1)
    subjects: list[str] = Field(default_factory=list)
    chapters: list[str] = Field(default_factory=list)
    years: list[int] = Field(default_factory=list)
    difficulties: list[str] = Field(default_factory=list)
    question_count: int = Field(..., ge=1, le=160)
    attempt_filter: Literal[
        "all", "attempted", "unattempted", "incorrect_only"
    ] = "all"
    duration_minutes: int | None = Field(default=None, ge=1)
    org_id: str | None = None
    batch_id: str | None = None


class CustomTestSummary(BaseModel):
    """Saved custom test metadata for listing."""

    id: str
    created_by: str
    org_id: str | None = None
    batch_id: str | None = None
    title: str
    exam: str
    config_json: dict[str, Any] = Field(default_factory=dict)
    question_ids: list[str] = Field(default_factory=list)
    duration_minutes: int
    created_at: str | None = None


class CustomTestDetailResponse(BaseModel):
    """Full custom test payload with ordered public questions."""

    id: str | None = None
    persisted: bool = True
    created_by: str
    org_id: str | None = None
    batch_id: str | None = None
    title: str
    exam: str
    config_json: dict[str, Any] = Field(default_factory=dict)
    question_ids: list[str] = Field(default_factory=list)
    duration_minutes: int
    created_at: str | None = None
    questions: list[QuestionPublic] = Field(default_factory=list)


def _extract_attempt_sets(
    client: Any, student_id: str, exam: str
) -> tuple[set[str], set[str]]:
    """Return (attempted_ids, incorrect_ids) from public.test_attempts."""
    attempted_ids: set[str] = set()
    incorrect_ids: set[str] = set()

    try:
        res = (
            client.table("test_attempts")
            .select("details_json")
            .eq("student_id", student_id)
            .eq("exam", exam)
            .execute()
        )
        attempts = res.data or []
    except Exception as exc:
        logger.warning("Failed to query test_attempts for filtering: %s", exc)
        return attempted_ids, incorrect_ids

    for att in attempts:
        raw_items = att.get("details_json") or att.get("responses_json") or []
        if not isinstance(raw_items, list):
            continue
        for item in raw_items:
            if not isinstance(item, dict):
                continue
            qid = str(item.get("question_id") or "").strip()
            if not qid:
                continue
            selected = str(item.get("selected_option") or "").strip()
            if not selected:
                continue
            attempted_ids.add(qid)
            if item.get("is_correct") is False:
                incorrect_ids.add(qid)

    return attempted_ids, incorrect_ids


def _fetch_questions_by_ids(
    client: Any, question_ids: list[str]
) -> dict[str, dict[str, Any]]:
    """Batch-fetch public question columns from public.questions keyed by string ID."""
    question_map: dict[str, dict[str, Any]] = {}
    for start in range(0, len(question_ids), QUESTION_BATCH_SIZE):
        batch = question_ids[start : start + QUESTION_BATCH_SIZE]
        typed_ids = [coerce_question_id(qid) for qid in batch]
        res = (
            client.table("questions")
            .select(PUBLIC_QUESTION_COLUMNS)
            .in_("id", typed_ids)
            .execute()
        )
        for row in res.data or []:
            question_map[str(row["id"])] = row
    return question_map


@router.post("/custom-tests/assemble", response_model=CustomTestDetailResponse)
def assemble_custom_test(
    payload: AssembleCustomTestRequest,
) -> CustomTestDetailResponse:
    """Assemble, optionally persist, and return a custom mock test."""
    student_id = payload.student_id.strip()
    title = payload.title.strip()
    exam = payload.exam.strip()
    subjects = [s.strip() for s in payload.subjects if s and s.strip()]
    chapters = [c.strip() for c in payload.chapters if c and c.strip()]
    years = sorted({int(y) for y in payload.years if y is not None})
    difficulties = [
        d.strip().capitalize() for d in payload.difficulties if d and d.strip()
    ]

    try:
        client = get_supabase_client()

        candidates: list[dict[str, Any]] = []
        start = 0
        while True:
            query = (
                client.table("questions")
                .select(PUBLIC_QUESTION_COLUMNS)
                .eq("exam", exam)
                .eq("is_verified", True)
            )
            if subjects:
                query = query.in_("subject", subjects)
            if chapters:
                query = query.in_("chapter", chapters)
            if years:
                query = query.in_("year", years)
            if difficulties:
                query = query.in_("difficulty", difficulties)

            res = query.range(start, start + PAGE_SIZE - 1).execute()
            batch = res.data or []
            candidates.extend(batch)
            if len(batch) < PAGE_SIZE:
                break
            start += PAGE_SIZE

        if payload.attempt_filter in ("attempted", "unattempted", "incorrect_only"):
            attempted_ids, incorrect_ids = _extract_attempt_sets(
                client, student_id, exam
            )
            if payload.attempt_filter == "attempted":
                candidates = [
                    row
                    for row in candidates
                    if str(row["id"]) in attempted_ids
                ]
            elif payload.attempt_filter == "unattempted":
                candidates = [
                    row
                    for row in candidates
                    if str(row["id"]) not in attempted_ids
                ]
            else:
                candidates = [
                    row
                    for row in candidates
                    if str(row["id"]) in incorrect_ids
                ]

        if not candidates:
            raise HTTPException(
                status_code=404,
                detail="No matching questions found for the selected criteria.",
            )

        sample_size = min(payload.question_count, len(candidates))
        sampled = random.sample(candidates, sample_size)
        ordered_ids = [str(row["id"]) for row in sampled]
        questions = [row_to_question_public(row) for row in sampled]
        recommended_duration = compute_legit_duration_minutes(
            exam, len(ordered_ids)
        )
        effective_duration = (
            payload.duration_minutes
            if payload.duration_minutes is not None
            else recommended_duration
        )

        config_json: dict[str, Any] = {
            "subjects": subjects,
            "chapters": chapters,
            "years": years,
            "difficulties": difficulties,
            "question_count": payload.question_count,
            "actual_question_count": len(ordered_ids),
            "attempt_filter": payload.attempt_filter,
            "recommended_duration_minutes": recommended_duration,
        }

        test_id: str | None = None
        persisted = False
        created_at: str | None = None

        try:
            insert_payload = {
                "created_by": student_id,
                "org_id": payload.org_id,
                "batch_id": payload.batch_id,
                "title": title,
                "exam": exam,
                "config_json": config_json,
                "question_ids": ordered_ids,
                "duration_minutes": effective_duration,
            }
            inserted = (
                client.table("custom_tests").insert(insert_payload).execute()
            )
            if inserted.data:
                row = inserted.data[0]
                test_id = str(row["id"])
                created_at = row.get("created_at")
                persisted = True
        except Exception as exc:
            logger.warning(
                "Failed to persist custom test (returning unpersisted): %s", exc
            )

        return CustomTestDetailResponse(
            id=test_id,
            persisted=persisted,
            created_by=student_id,
            org_id=payload.org_id,
            batch_id=payload.batch_id,
            title=title,
            exam=exam,
            config_json=config_json,
            question_ids=ordered_ids,
            duration_minutes=effective_duration,
            created_at=created_at,
            questions=questions,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to assemble custom test: {exc}",
        ) from exc


@router.get("/custom-tests", response_model=list[CustomTestSummary])
def list_custom_tests(
    student_id: str = Query(..., min_length=1),
) -> list[CustomTestSummary]:
    """List saved custom tests for a student ordered by newest first."""
    cleaned_student_id = student_id.strip()

    try:
        client = get_supabase_client()
        res = (
            client.table("custom_tests")
            .select(
                "id, created_by, org_id, batch_id, title, exam, "
                "config_json, question_ids, duration_minutes, created_at"
            )
            .eq("created_by", cleaned_student_id)
            .order("created_at", desc=True)
            .execute()
        )
        rows = res.data or []
    except Exception as exc:
        logger.warning("Failed to list custom tests gracefully: %s", exc)
        return []

    return [
        CustomTestSummary(
            id=str(row["id"]),
            created_by=str(row["created_by"]),
            org_id=row.get("org_id"),
            batch_id=row.get("batch_id"),
            title=str(row["title"]),
            exam=str(row["exam"]),
            config_json=row.get("config_json") or {},
            question_ids=[str(qid) for qid in (row.get("question_ids") or [])],
            duration_minutes=int(row["duration_minutes"]),
            created_at=row.get("created_at"),
        )
        for row in rows
    ]


@router.get("/custom-tests/{test_id}", response_model=CustomTestDetailResponse)
def get_custom_test(test_id: str) -> CustomTestDetailResponse:
    """Fetch a saved custom test and its ordered public questions."""
    cleaned_id = test_id.strip()

    try:
        client = get_supabase_client()
        res = (
            client.table("custom_tests")
            .select(
                "id, created_by, org_id, batch_id, title, exam, "
                "config_json, question_ids, duration_minutes, created_at"
            )
            .eq("id", cleaned_id)
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            raise HTTPException(
                status_code=404, detail="Custom test not found."
            )

        test_row = rows[0]
        ordered_ids = [
            str(qid) for qid in (test_row.get("question_ids") or [])
        ]
        question_map = (
            _fetch_questions_by_ids(client, ordered_ids) if ordered_ids else {}
        )
        ordered_questions = [
            row_to_question_public(question_map[qid])
            for qid in ordered_ids
            if qid in question_map
        ]

        return CustomTestDetailResponse(
            id=str(test_row["id"]),
            persisted=True,
            created_by=str(test_row["created_by"]),
            org_id=test_row.get("org_id"),
            batch_id=test_row.get("batch_id"),
            title=str(test_row["title"]),
            exam=str(test_row["exam"]),
            config_json=test_row.get("config_json") or {},
            question_ids=ordered_ids,
            duration_minutes=int(test_row["duration_minutes"]),
            created_at=test_row.get("created_at"),
            questions=ordered_questions,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to load custom test: {exc}",
        ) from exc
