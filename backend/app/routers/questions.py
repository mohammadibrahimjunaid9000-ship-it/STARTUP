"""Endpoints for exam filters, questions, hints, and server-side grading."""

from collections import defaultdict
import logging
import math
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.db import get_supabase_client
from app.schemas import (
    ChapterCount,
    ExamCode,
    FilterMetadataResponse,
    GradeBatchRequest,
    GradeBatchResponse,
    GradeItemResult,
    PaginatedQuestionsResponse,
    QuestionHintResponse,
    QuestionPublic,
)

router = APIRouter(tags=["questions"])
logger = logging.getLogger(__name__)

PRACTICE_BANK_SHIFT = "Chapterwise Practice Bank"
EAMCET_EXAMS = {"TG_EAMCET", "AP_EAMCET"}
PAGE_SIZE = 1000


def coerce_question_id(question_id: str) -> int | str:
    """Cast numeric question_id strings to int for typed .eq/.in_ queries against public.questions.id."""
    cleaned = question_id.strip()
    if cleaned.isdigit():
        return int(cleaned)
    return cleaned


def row_to_question_public(row: dict[str, Any]) -> QuestionPublic:
    """Map a public.questions row to QuestionPublic without exposing correct_option."""
    return QuestionPublic(
        id=str(row["id"]),
        exam=row["exam"],
        year=row.get("year"),
        shift=row.get("shift"),
        subject=row["subject"],
        chapter=row["chapter"],
        topic=row.get("topic"),
        question_type=row["question_type"],
        question_latex=row["question_latex"],
        options_json=row.get("options_json"),
        image_url=row.get("image_url"),
        has_hint=bool(row.get("hint")),
        has_video=bool(row.get("video_url")),
    )


def _marking_scheme(exam: str) -> tuple[float, float]:
    """Return (positive_marks, negative_marks) for the given exam."""
    if exam.strip().upper() in EAMCET_EXAMS:
        return (1.0, 0.0)
    return (4.0, -1.0)


def _answers_match(selected: str, correct: str) -> bool:
    """Compare normalized answers with case-insensitive string or float tolerance."""
    sel = selected.strip()
    cor = correct.strip()
    if not sel or not cor:
        return False
    if sel.lower() == cor.lower():
        return True
    try:
        sel_num = float(sel)
        cor_num = float(cor)
        if math.isfinite(sel_num) and math.isfinite(cor_num):
            return abs(sel_num - cor_num) <= 1e-2
    except ValueError:
        pass
    return False


@router.get("/filters", response_model=FilterMetadataResponse)
def get_exam_filters(
    exam: ExamCode = Query(..., description="Exam code to fetch filter metadata for"),
) -> FilterMetadataResponse:
    """Return live years, shifts by year, subjects, and chapter counts for an exam."""
    try:
        client = get_supabase_client()
        years_set: set[int] = set()
        shifts_map: dict[int, set[str]] = defaultdict(set)
        subjects_set: set[str] = set()
        chapter_counts: dict[str, dict[str, int]] = defaultdict(
            lambda: defaultdict(int)
        )

        start = 0
        while True:
            res = (
                client.table("questions")
                .select("year, shift, subject, chapter")
                .eq("exam", exam)
                .eq("is_verified", True)
                .range(start, start + PAGE_SIZE - 1)
                .execute()
            )
            rows = res.data or []
            for row in rows:
                year = row.get("year")
                shift = row.get("shift")
                subject = row.get("subject")
                chapter = row.get("chapter")

                if isinstance(year, int):
                    years_set.add(year)
                    if (
                        isinstance(shift, str)
                        and shift.strip()
                        and shift.strip() != PRACTICE_BANK_SHIFT
                    ):
                        shifts_map[year].add(shift.strip())

                if isinstance(subject, str) and subject.strip():
                    subj = subject.strip()
                    subjects_set.add(subj)
                    if isinstance(chapter, str) and chapter.strip():
                        chapter_counts[subj][chapter.strip()] += 1

            if len(rows) < PAGE_SIZE:
                break
            start += PAGE_SIZE

        sorted_years = sorted(years_set, reverse=True)
        shifts_by_year = {
            year: sorted(shifts_map[year])
            for year in sorted_years
            if shifts_map.get(year)
        }
        sorted_subjects = sorted(subjects_set)
        chapters_by_subject = {
            subj: [
                ChapterCount(chapter=chap, count=cnt)
                for chap, cnt in sorted(chapter_counts[subj].items())
            ]
            for subj in sorted_subjects
        }

        return FilterMetadataResponse(
            exam=exam,
            years=sorted_years,
            shifts_by_year=shifts_by_year,
            subjects=sorted_subjects,
            chapters_by_subject=chapters_by_subject,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to fetch filter metadata: {exc}",
        ) from exc


@router.get("/questions", response_model=PaginatedQuestionsResponse)
def list_questions(
    exam: ExamCode = Query(...),
    subject: str | None = Query(default=None),
    chapter: str | None = Query(default=None),
    topic: str | None = Query(default=None),
    year: int | None = Query(default=None),
    shift: str | None = Query(default=None),
    limit: int = Query(default=20, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
) -> PaginatedQuestionsResponse:
    """Fetch paginated questions without exposing correct_option."""
    try:
        client = get_supabase_client()
        query = (
            client.table("questions")
            .select(
                "id, exam, year, shift, subject, chapter, topic, "
                "question_type, question_latex, options_json, image_url, hint, video_url",
                count="exact",
            )
            .eq("exam", exam)
            .eq("is_verified", True)
        )

        if subject:
            query = query.eq("subject", subject)
        if chapter:
            query = query.eq("chapter", chapter)
        if topic:
            query = query.eq("topic", topic)
        if year is not None:
            query = query.eq("year", year)
        if shift:
            query = query.eq("shift", shift)

        res = (
            query.order("year", desc=True, nullsfirst=False)
            .order("id")
            .range(offset, offset + limit - 1)
            .execute()
        )

        items = [row_to_question_public(row) for row in (res.data or [])]

        return PaginatedQuestionsResponse(
            total=res.count or 0,
            limit=limit,
            offset=offset,
            items=items,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to fetch questions: {exc}",
        ) from exc


@router.get("/questions/{question_id}/hint", response_model=QuestionHintResponse)
def get_question_hint(question_id: str) -> QuestionHintResponse:
    """Return the conceptual hint for a specific question."""
    try:
        client = get_supabase_client()
        res = (
            client.table("questions")
            .select("id, hint")
            .eq("id", coerce_question_id(question_id))
            .limit(1)
            .execute()
        )
        rows = res.data or []
        if not rows:
            raise HTTPException(
                status_code=404,
                detail=f"Question {question_id} not found.",
            )
        return QuestionHintResponse(
            question_id=str(rows[0]["id"]),
            hint=rows[0].get("hint"),
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to fetch hint: {exc}",
        ) from exc


@router.post("/grade", response_model=GradeBatchResponse)
def grade_submission(payload: GradeBatchRequest) -> GradeBatchResponse:
    """Grade one or more submitted answers server-side against Supabase."""
    if not payload.items:
        return GradeBatchResponse(
            total_questions=0,
            attempted=0,
            correct=0,
            incorrect=0,
            total_score=0.0,
            results=[],
        )

    try:
        client = get_supabase_client()
        raw_question_ids = list({item.question_id.strip() for item in payload.items})
        typed_question_ids = [coerce_question_id(qid) for qid in raw_question_ids]

        res = (
            client.table("questions")
            .select("id, correct_option, hint, video_url")
            .in_("id", typed_question_ids)
            .execute()
        )
        question_map = {str(row["id"]): row for row in (res.data or [])}

        missing_ids = [qid for qid in raw_question_ids if qid not in question_map]
        if missing_ids:
            raise HTTPException(
                status_code=404,
                detail=f"Unknown question_id(s): {', '.join(missing_ids[:5])}",
            )

        pos_marks, neg_marks = _marking_scheme(payload.exam)
        attempted = 0
        correct = 0
        incorrect = 0
        total_score = 0.0
        results: list[GradeItemResult] = []

        for item in payload.items:
            qid = item.question_id.strip()
            row = question_map[qid]
            correct_option = str(row.get("correct_option") or "")
            selected_trimmed = item.selected_option.strip()

            if not selected_trimmed:
                is_correct = False
                marks_awarded = 0.0
            else:
                attempted += 1
                is_correct = _answers_match(selected_trimmed, correct_option)
                if is_correct:
                    correct += 1
                    marks_awarded = pos_marks
                else:
                    incorrect += 1
                    marks_awarded = neg_marks

            total_score += marks_awarded
            results.append(
                GradeItemResult(
                    question_id=qid,
                    is_correct=is_correct,
                    selected_option=item.selected_option,
                    correct_option=correct_option,
                    hint=row.get("hint"),
                    video_url=row.get("video_url"),
                    marks_awarded=marks_awarded,
                )
            )

        attempt_id: str | None = None
        student_id = (payload.student_id or "").strip()
        if student_id:
            try:
                attempt_row = {
                    "student_id": student_id,
                    "org_id": payload.org_id,
                    "batch_id": payload.batch_id,
                    "exam": payload.exam,
                    "mode": payload.mode,
                    "year": payload.year,
                    "shift": payload.shift,
                    "subject": payload.subject,
                    "chapter": payload.chapter,
                    "total_questions": len(payload.items),
                    "attempted": attempted,
                    "correct": correct,
                    "incorrect": incorrect,
                    "total_score": total_score,
                    "duration_seconds": payload.duration_seconds,
                    "details_json": [r.model_dump() for r in results],
                }
                insert_res = (
                    client.table("test_attempts").insert(attempt_row).execute()
                )
                if insert_res.data:
                    attempt_id = str(insert_res.data[0]["id"])
            except Exception as exc:
                # Gracefully degrade if 002_core_student_features.sql is not applied yet.
                logger.warning("Failed to persist test_attempt: %s", exc)

        return GradeBatchResponse(
            total_questions=len(payload.items),
            attempted=attempted,
            correct=correct,
            incorrect=incorrect,
            total_score=total_score,
            attempt_id=attempt_id,
            results=results,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to grade submission: {exc}",
        ) from exc
