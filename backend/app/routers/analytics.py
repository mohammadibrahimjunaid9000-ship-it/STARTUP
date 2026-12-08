"""Endpoints for post-test analytics and deterministic diagnostic remarks."""

from collections import defaultdict
import logging
from typing import Any

from fastapi import APIRouter, Query

from app.db import get_supabase_client
from app.routers.questions import EAMCET_EXAMS, coerce_question_id
from app.schemas import AnalyticsResponse, ChapterAnalyticsItem, ExamCode

router = APIRouter(tags=["analytics"])
logger = logging.getLogger(__name__)

NEGATIVE_MARKING_EXAMS = {"JEE_MAIN", "NEET", "JEE_ADVANCED"}
QUESTION_BATCH_SIZE = 200


def _empty_analytics(student_id: str, exam: ExamCode | None) -> AnalyticsResponse:
    """Return a zeroed analytics payload when no attempts exist or storage is unavailable."""
    return AnalyticsResponse(
        student_id=student_id,
        exam=exam,
        total_attempts=0,
        total_questions_attempted=0,
        overall_accuracy_pct=0.0,
        total_score=0.0,
        avg_time_per_question_sec=0.0,
        chapter_breakdown=[],
        wrong_question_ids=[],
        remarks=[
            "No test attempts recorded yet. Complete a practice set or mock test to unlock diagnostic analytics."
        ],
    )


def _fetch_question_meta(
    client: Any, question_ids: list[str]
) -> dict[str, tuple[str, str]]:
    """Batch-fetch (subject, chapter) for question IDs from public.questions."""
    meta: dict[str, tuple[str, str]] = {}
    if not question_ids:
        return meta

    for start in range(0, len(question_ids), QUESTION_BATCH_SIZE):
        batch = question_ids[start : start + QUESTION_BATCH_SIZE]
        typed_ids = [coerce_question_id(qid) for qid in batch]
        try:
            res = (
                client.table("questions")
                .select("id, subject, chapter")
                .in_("id", typed_ids)
                .execute()
            )
            for row in res.data or []:
                subj = str(row.get("subject") or "General").strip() or "General"
                chap = str(row.get("chapter") or "Mixed").strip() or "Mixed"
                meta[str(row["id"])] = (subj, chap)
        except Exception as exc:
            logger.warning("Failed to fetch question metadata batch: %s", exc)

    return meta


def _generate_remarks(
    *,
    exam: ExamCode | None,
    overall_accuracy_pct: float,
    avg_time_per_question_sec: float,
    chapter_breakdown: list[ChapterAnalyticsItem],
) -> list[str]:
    """Generate deterministic, data-driven diagnostic remarks from aggregated metrics."""
    remarks: list[str] = []

    # 1. Negative marking loss warnings for +4/-1 exams
    neg_loss_chapters = [
        ch
        for ch in chapter_breakdown
        if ch.exam.upper() in NEGATIVE_MARKING_EXAMS
        and ch.incorrect >= 2
        and (ch.correct == 0 or ch.incorrect >= ch.correct)
    ]
    if neg_loss_chapters:
        top_loss = neg_loss_chapters[0]
        remarks.append(
            f"Negative-marking alert in {top_loss.subject} — {top_loss.chapter} "
            f"({top_loss.exam}): {top_loss.incorrect} incorrect vs {top_loss.correct} correct "
            f"(net score {top_loss.net_score:g}). Skip uncertain guesses in +4/-1 papers."
        )

    # 2. Weak chapters (<50% accuracy)
    weak_chapters = [ch for ch in chapter_breakdown if ch.accuracy_pct < 50.0]
    if weak_chapters:
        names = ", ".join(
            f"{ch.chapter} ({ch.accuracy_pct:.0f}%)" for ch in weak_chapters[:3]
        )
        remarks.append(
            f"Priority revision needed (<50% accuracy): {names}. "
            "Focus on conceptual hints and chapter-wise PYQs before timed mocks."
        )

    # 3. Pacing warning
    pace_threshold = 90.0 if (exam and exam in EAMCET_EXAMS) else 120.0
    if avg_time_per_question_sec > pace_threshold:
        remarks.append(
            f"Pacing warning: averaging {avg_time_per_question_sec:.0f}s per question "
            f"(target <= {pace_threshold:.0f}s). Practice timed sets to build speed."
        )

    # 4. Strong mastery (>=80% accuracy with meaningful sample)
    strong_chapters = [
        ch
        for ch in chapter_breakdown
        if ch.accuracy_pct >= 80.0 and ch.attempted >= 3
    ]
    if strong_chapters:
        strong_chapters_sorted = sorted(
            strong_chapters, key=lambda c: (-c.accuracy_pct, -c.attempted)
        )
        names = ", ".join(
            f"{ch.chapter} ({ch.accuracy_pct:.0f}%)"
            for ch in strong_chapters_sorted[:3]
        )
        remarks.append(f"Strong mastery (>=80% accuracy): {names}.")

    # 5. Fallback balanced remark if none of the specific triggers fired
    if not remarks:
        remarks.append(
            f"Steady progress at {overall_accuracy_pct:.1f}% overall accuracy. "
            "Continue mixed-chapter practice to push accuracy above 80%."
        )

    return remarks


@router.get("/analytics", response_model=AnalyticsResponse)
def get_student_analytics(
    student_id: str = Query(..., min_length=1),
    exam: ExamCode | None = Query(default=None),
) -> AnalyticsResponse:
    """Compute post-test analytics and diagnostic remarks from public.test_attempts."""
    cleaned_student_id = student_id.strip()

    try:
        client = get_supabase_client()
        query = (
            client.table("test_attempts")
            .select(
                "id, exam, mode, subject, chapter, attempted, correct, incorrect, "
                "total_score, duration_seconds, details_json"
            )
            .eq("student_id", cleaned_student_id)
        )
        if exam:
            query = query.eq("exam", exam)

        res = query.order("created_at", desc=True).execute()
        attempts = res.data or []
    except Exception as exc:
        logger.warning("Analytics query failed gracefully: %s", exc)
        return _empty_analytics(cleaned_student_id, exam)

    if not attempts:
        return _empty_analytics(cleaned_student_id, exam)

    # Collect all question IDs from details_json for accurate subject/chapter mapping
    all_qids: list[str] = []
    seen_qids: set[str] = set()
    for att in attempts:
        details = att.get("details_json") or []
        if not isinstance(details, list):
            continue
        for item in details:
            if isinstance(item, dict) and item.get("question_id"):
                qid = str(item["question_id"]).strip()
                if qid and qid not in seen_qids:
                    seen_qids.add(qid)
                    all_qids.append(qid)

    question_meta = _fetch_question_meta(client, all_qids)

    total_attempts = len(attempts)
    total_questions_attempted = 0
    total_correct = 0
    total_score = 0.0
    timed_seconds = 0
    timed_attempted = 0

    chapter_stats: dict[tuple[str, str, str], dict[str, Any]] = defaultdict(
        lambda: {"attempted": 0, "correct": 0, "incorrect": 0, "net_score": 0.0}
    )
    wrong_question_ids: list[str] = []
    seen_wrong: set[str] = set()

    for att in attempts:
        att_exam = str(att.get("exam") or "UNKNOWN").strip()
        att_subject = str(att.get("subject") or "General").strip() or "General"
        att_chapter = str(att.get("chapter") or "Mixed").strip() or "Mixed"

        att_attempted = int(att.get("attempted") or 0)
        att_correct = int(att.get("correct") or 0)
        att_score = float(att.get("total_score") or 0.0)
        att_duration = att.get("duration_seconds")

        total_questions_attempted += att_attempted
        total_correct += att_correct
        total_score += att_score

        if isinstance(att_duration, (int, float)) and att_duration > 0 and att_attempted > 0:
            timed_seconds += int(att_duration)
            timed_attempted += att_attempted

        details = att.get("details_json") or []
        if not isinstance(details, list):
            continue

        for item in details:
            if not isinstance(item, dict):
                continue
            selected = str(item.get("selected_option") or "").strip()
            if not selected:
                continue

            qid = str(item.get("question_id") or "").strip()
            is_correct = bool(item.get("is_correct"))
            marks = float(item.get("marks_awarded") or 0.0)

            subj, chap = question_meta.get(qid, (att_subject, att_chapter))
            bucket = chapter_stats[(att_exam, subj, chap)]
            bucket["attempted"] += 1
            bucket["net_score"] += marks
            if is_correct:
                bucket["correct"] += 1
            else:
                bucket["incorrect"] += 1
                if qid and qid not in seen_wrong:
                    seen_wrong.add(qid)
                    wrong_question_ids.append(qid)

    overall_accuracy_pct = (
        round((total_correct / total_questions_attempted) * 100.0, 2)
        if total_questions_attempted > 0
        else 0.0
    )
    avg_time_per_question_sec = (
        round(timed_seconds / timed_attempted, 2) if timed_attempted > 0 else 0.0
    )

    chapter_breakdown = [
        ChapterAnalyticsItem(
            exam=ch_exam,
            subject=subj,
            chapter=chap,
            attempted=stats["attempted"],
            correct=stats["correct"],
            incorrect=stats["incorrect"],
            accuracy_pct=round(
                (stats["correct"] / stats["attempted"]) * 100.0, 2
            )
            if stats["attempted"] > 0
            else 0.0,
            net_score=round(stats["net_score"], 2),
        )
        for (ch_exam, subj, chap), stats in chapter_stats.items()
    ]
    chapter_breakdown.sort(
        key=lambda c: (c.accuracy_pct, -c.incorrect, -c.attempted, c.chapter)
    )

    remarks = _generate_remarks(
        exam=exam,
        overall_accuracy_pct=overall_accuracy_pct,
        avg_time_per_question_sec=avg_time_per_question_sec,
        chapter_breakdown=chapter_breakdown,
    )

    return AnalyticsResponse(
        student_id=cleaned_student_id,
        exam=exam,
        total_attempts=total_attempts,
        total_questions_attempted=total_questions_attempted,
        overall_accuracy_pct=overall_accuracy_pct,
        total_score=round(total_score, 2),
        avg_time_per_question_sec=avg_time_per_question_sec,
        chapter_breakdown=chapter_breakdown,
        wrong_question_ids=wrong_question_ids,
        remarks=remarks,
    )
