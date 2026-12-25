"""Endpoints for the Spaced-Repetition Doubt Queue (SM-2 scheduling + segregations)."""

from datetime import datetime, timedelta, timezone
import logging
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.db import get_supabase_client
from app.routers.questions import coerce_question_id, row_to_question_public
from app.schemas import QuestionPublic

router = APIRouter(tags=["doubt_queue"])
logger = logging.getLogger(__name__)

PUBLIC_QUESTION_COLUMNS = (
    "id, exam, year, shift, subject, chapter, topic, difficulty, "
    "question_type, question_latex, options_json, image_url, hint, video_url"
)
QUESTION_BATCH_SIZE = 200
DIFFICULTY_ORDER = {"Hard": 0, "Medium": 1, "Easy": 2}

DoubtSource = Literal[
    "manual",
    "incorrect_attempt",
    "bookmark",
    "pyq_practice",
    "mock_test",
]
ReviewRating = Literal["again", "hard", "good", "easy"]
DoubtSortMode = Literal["due", "fifo", "lifo", "difficulty", "year"]


class AddDoubtRequest(BaseModel):
    """Request payload to add or re-activate a question in the doubt queue."""

    student_id: str = Field(..., min_length=1)
    question_id: str = Field(..., min_length=1)
    exam: str = Field(..., min_length=1)
    subject: str | None = None
    chapter: str | None = None
    note: str | None = None
    source: DoubtSource = "manual"
    org_id: str | None = None
    batch_id: str | None = None


class ReviewDoubtRequest(BaseModel):
    """Request payload for submitting an SM-2 review rating."""

    student_id: str = Field(..., min_length=1)
    rating: ReviewRating


class DoubtQueueItemResponse(BaseModel):
    """Doubt queue entry enriched with public question details (no correct_option)."""

    id: str
    student_id: str
    org_id: str | None = None
    batch_id: str | None = None
    question_id: str
    exam: str
    subject: str | None = None
    chapter: str | None = None
    source: str
    note: str | None = None
    status: str
    repetitions: int
    interval_days: int
    ease_factor: float
    next_review_at: str
    last_reviewed_at: str | None = None
    created_at: str | None = None
    difficulty: str | None = None
    year: int | None = None
    question: QuestionPublic | None = None


def _utc_now() -> datetime:
    """Return current UTC datetime."""
    return datetime.now(timezone.utc)


def _fetch_questions_by_ids(
    client: Any, question_ids: list[str]
) -> dict[str, dict[str, Any]]:
    """Batch-fetch public question columns from public.questions keyed by string ID."""
    question_map: dict[str, dict[str, Any]] = {}
    for start in range(0, len(question_ids), QUESTION_BATCH_SIZE):
        batch = question_ids[start : start + QUESTION_BATCH_SIZE]
        typed_ids = [coerce_question_id(qid) for qid in batch]
        try:
            res = (
                client.table("questions")
                .select(PUBLIC_QUESTION_COLUMNS)
                .in_("id", typed_ids)
                .execute()
            )
            for row in res.data or []:
                question_map[str(row["id"])] = row
        except Exception as exc:
            logger.warning("Failed to enrich doubt queue questions: %s", exc)
    return question_map


def _row_to_doubt_response(
    row: dict[str, Any], q_row: dict[str, Any] | None
) -> DoubtQueueItemResponse:
    """Convert a doubt_queue row + optional question row into DoubtQueueItemResponse."""
    return DoubtQueueItemResponse(
        id=str(row["id"]),
        student_id=str(row["student_id"]),
        org_id=row.get("org_id"),
        batch_id=row.get("batch_id"),
        question_id=str(row["question_id"]),
        exam=str(row["exam"]),
        subject=row.get("subject") or (q_row.get("subject") if q_row else None),
        chapter=row.get("chapter") or (q_row.get("chapter") if q_row else None),
        source=str(row.get("source") or "manual"),
        note=row.get("note"),
        status=str(row.get("status") or "active"),
        repetitions=int(row.get("repetitions") or 0),
        interval_days=int(row.get("interval_days") or 1),
        ease_factor=float(row.get("ease_factor") or 2.5),
        next_review_at=str(row.get("next_review_at") or ""),
        last_reviewed_at=(
            str(row["last_reviewed_at"]) if row.get("last_reviewed_at") else None
        ),
        created_at=str(row["created_at"]) if row.get("created_at") else None,
        difficulty=q_row.get("difficulty") if q_row else None,
        year=q_row.get("year") if q_row else None,
        question=row_to_question_public(q_row) if q_row else None,
    )


def _apply_sm2(
    *,
    rating: ReviewRating,
    repetitions: int,
    interval_days: int,
    ease_factor: float,
    current_status: str,
) -> tuple[int, int, float, str]:
    """Compute next (repetitions, interval_days, ease_factor, status) via SM-2."""
    new_reps = repetitions
    new_interval = interval_days
    new_ease = ease_factor
    new_status = current_status or "active"

    if rating == "again":
        new_reps = 0
        new_interval = 1
        new_ease = max(1.3, round(ease_factor - 0.2, 4))
        new_status = "active"
    elif rating == "hard":
        new_interval = max(1, round(interval_days * 1.2))
        new_ease = max(1.3, round(ease_factor - 0.15, 4))
        new_status = "active"
    elif rating == "good":
        new_reps = repetitions + 1
        if new_reps == 1:
            new_interval = 1
        elif new_reps == 2:
            new_interval = 6
        else:
            new_interval = max(1, round(interval_days * ease_factor))
        new_status = "active"
    else:  # easy
        new_reps = repetitions + 1
        new_interval = max(4, round(interval_days * ease_factor * 1.3))
        new_ease = round(ease_factor + 0.15, 4)
        if new_reps >= 4 and new_interval >= 21:
            new_status = "mastered"
        else:
            new_status = "active"

    return new_reps, new_interval, new_ease, new_status


@router.post("/doubt-queue", response_model=DoubtQueueItemResponse)
def add_to_doubt_queue(payload: AddDoubtRequest) -> DoubtQueueItemResponse:
    """Add or re-activate a question in the student's spaced-repetition doubt queue."""
    student_id = payload.student_id.strip()
    question_id = payload.question_id.strip()
    exam = payload.exam.strip()
    now_iso = _utc_now().isoformat()

    try:
        client = get_supabase_client()
        existing = (
            client.table("doubt_queue")
            .select("*")
            .eq("student_id", student_id)
            .eq("question_id", question_id)
            .limit(1)
            .execute()
        )
        rows = existing.data or []

        if rows:
            current = rows[0]
            update_fields: dict[str, Any] = {
                "exam": exam,
                "source": payload.source,
                "org_id": payload.org_id if payload.org_id is not None else current.get("org_id"),
                "batch_id": payload.batch_id if payload.batch_id is not None else current.get("batch_id"),
            }
            if payload.subject is not None:
                update_fields["subject"] = payload.subject.strip() or None
            if payload.chapter is not None:
                update_fields["chapter"] = payload.chapter.strip() or None
            if payload.note is not None:
                update_fields["note"] = payload.note

            if str(current.get("status") or "") == "mastered":
                update_fields["status"] = "active"
                update_fields["next_review_at"] = now_iso

            updated = (
                client.table("doubt_queue")
                .update(update_fields)
                .eq("id", current["id"])
                .execute()
            )
            saved_row = updated.data[0] if updated.data else {**current, **update_fields}
        else:
            insert_payload = {
                "student_id": student_id,
                "org_id": payload.org_id,
                "batch_id": payload.batch_id,
                "question_id": question_id,
                "exam": exam,
                "subject": payload.subject.strip() if payload.subject else None,
                "chapter": payload.chapter.strip() if payload.chapter else None,
                "source": payload.source,
                "note": payload.note,
                "status": "active",
                "repetitions": 0,
                "interval_days": 1,
                "ease_factor": 2.5,
                "next_review_at": now_iso,
            }
            inserted = (
                client.table("doubt_queue").insert(insert_payload).execute()
            )
            if not inserted.data:
                raise HTTPException(
                    status_code=503,
                    detail="Failed to add item to doubt queue.",
                )
            saved_row = inserted.data[0]

        q_map = _fetch_questions_by_ids(client, [question_id])
        return _row_to_doubt_response(saved_row, q_map.get(question_id))
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Doubt queue unavailable: {exc}",
        ) from exc


@router.get("/doubt-queue", response_model=list[DoubtQueueItemResponse])
def list_doubt_queue(
    student_id: str = Query(..., min_length=1),
    exam: str | None = Query(default=None),
    due_only: bool = Query(default=True),
    subject: str | None = Query(default=None),
    chapter: str | None = Query(default=None),
    year: int | None = Query(default=None),
    difficulty: str | None = Query(default=None),
    status: Literal["active", "mastered", "all"] | None = Query(default=None),
    source: str | None = Query(default=None),
    sort_by: DoubtSortMode = Query(default="due"),
) -> list[DoubtQueueItemResponse]:
    """List queued doubts with full segregation (subject/chapter/year/difficulty) and ordering (due/fifo/lifo)."""
    cleaned_student = student_id.strip()
    now_iso = _utc_now().isoformat()

    try:
        client = get_supabase_client()
        query = (
            client.table("doubt_queue")
            .select("*")
            .eq("student_id", cleaned_student)
        )
        if exam and exam.strip():
            query = query.eq("exam", exam.strip())
        if source and source.strip():
            query = query.eq("source", source.strip())
        if due_only:
            query = query.eq("status", "active").lte("next_review_at", now_iso)
        elif status and status != "all":
            query = query.eq("status", status)

        res = query.order("next_review_at", desc=False).execute()
        rows = res.data or []
    except Exception as exc:
        logger.warning("Doubt queue list failed gracefully: %s", exc)
        return []

    if not rows:
        return []

    q_ids = [str(r["question_id"]) for r in rows if r.get("question_id")]
    q_map = _fetch_questions_by_ids(client, q_ids)

    items = [
        _row_to_doubt_response(row, q_map.get(str(row["question_id"])))
        for row in rows
    ]

    # Apply segregation filters (supporting both stored metadata and enriched question fields)
    if subject and subject.strip():
        target_subj = subject.strip().lower()
        items = [
            it
            for it in items
            if (it.subject or "").strip().lower() == target_subj
        ]
    if chapter and chapter.strip():
        target_chap = chapter.strip().lower()
        items = [
            it
            for it in items
            if (it.chapter or "").strip().lower() == target_chap
        ]
    if year is not None:
        items = [it for it in items if it.year == year]
    if difficulty and difficulty.strip():
        target_diff = difficulty.strip().lower()
        items = [
            it
            for it in items
            if (it.difficulty or "").strip().lower() == target_diff
        ]

    # Apply requested ordering
    if sort_by == "fifo":
        items.sort(key=lambda it: it.created_at or "")
    elif sort_by == "lifo":
        items.sort(key=lambda it: it.created_at or "", reverse=True)
    elif sort_by == "difficulty":
        items.sort(
            key=lambda it: (
                DIFFICULTY_ORDER.get((it.difficulty or "").capitalize(), 99),
                it.next_review_at,
            )
        )
    elif sort_by == "year":
        items.sort(key=lambda it: (-(it.year or 0), it.next_review_at))
    else:
        items.sort(key=lambda it: it.next_review_at)

    return items


@router.post("/doubt-queue/{item_id}/review", response_model=DoubtQueueItemResponse)
def review_doubt_item(
    item_id: str, payload: ReviewDoubtRequest
) -> DoubtQueueItemResponse:
    """Apply SM-2 spaced-repetition update for a queued doubt item."""
    cleaned_id = item_id.strip()
    student_id = payload.student_id.strip()

    try:
        client = get_supabase_client()
        existing = (
            client.table("doubt_queue")
            .select("*")
            .eq("id", cleaned_id)
            .eq("student_id", student_id)
            .limit(1)
            .execute()
        )
        rows = existing.data or []
        if not rows:
            raise HTTPException(status_code=404, detail="Doubt queue item not found.")

        current = rows[0]
        new_reps, new_interval, new_ease, new_status = _apply_sm2(
            rating=payload.rating,
            repetitions=int(current.get("repetitions") or 0),
            interval_days=int(current.get("interval_days") or 1),
            ease_factor=float(current.get("ease_factor") or 2.5),
            current_status=str(current.get("status") or "active"),
        )

        now = _utc_now()
        next_review = now + timedelta(days=new_interval)
        update_fields = {
            "repetitions": new_reps,
            "interval_days": new_interval,
            "ease_factor": new_ease,
            "status": new_status,
            "last_reviewed_at": now.isoformat(),
            "next_review_at": next_review.isoformat(),
        }

        updated = (
            client.table("doubt_queue")
            .update(update_fields)
            .eq("id", cleaned_id)
            .eq("student_id", student_id)
            .execute()
        )
        saved_row = updated.data[0] if updated.data else {**current, **update_fields}
        q_map = _fetch_questions_by_ids(client, [str(saved_row["question_id"])])
        return _row_to_doubt_response(
            saved_row, q_map.get(str(saved_row["question_id"]))
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to review doubt item: {exc}",
        ) from exc


@router.delete("/doubt-queue/{item_id}")
def delete_doubt_item(
    item_id: str,
    student_id: str = Query(..., min_length=1),
) -> dict[str, Any]:
    """Remove an item from a student's doubt queue."""
    cleaned_id = item_id.strip()
    cleaned_student = student_id.strip()

    try:
        client = get_supabase_client()
        existing = (
            client.table("doubt_queue")
            .select("id")
            .eq("id", cleaned_id)
            .eq("student_id", cleaned_student)
            .limit(1)
            .execute()
        )
        if not (existing.data or []):
            raise HTTPException(status_code=404, detail="Doubt queue item not found.")

        (
            client.table("doubt_queue")
            .delete()
            .eq("id", cleaned_id)
            .eq("student_id", cleaned_student)
            .execute()
        )
        return {"deleted": True, "id": cleaned_id}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to delete doubt item: {exc}",
        ) from exc
