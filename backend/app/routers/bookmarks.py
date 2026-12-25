"""Endpoints for toggling and listing student question bookmarks."""

from fastapi import APIRouter, HTTPException, Query

from app.db import get_supabase_client
from app.routers.questions import coerce_question_id, row_to_question_public
from app.schemas import (
    BookmarkItem,
    BookmarkListResponse,
    BookmarkToggleRequest,
    BookmarkToggleResponse,
    ExamCode,
)

router = APIRouter(tags=["bookmarks"])

PUBLIC_QUESTION_COLUMNS = (
    "id, exam, year, shift, subject, chapter, topic, "
    "question_type, question_latex, options_json, image_url, hint, video_url"
)


@router.post("/bookmarks/toggle", response_model=BookmarkToggleResponse)
def toggle_bookmark(payload: BookmarkToggleRequest) -> BookmarkToggleResponse:
    """Toggle a question bookmark for a student (insert if absent, delete if present)."""
    student_id = payload.student_id.strip()
    question_id = payload.question_id.strip()

    try:
        client = get_supabase_client()
        existing = (
            client.table("question_bookmarks")
            .select("id")
            .eq("student_id", student_id)
            .eq("question_id", question_id)
            .limit(1)
            .execute()
        )
        rows = existing.data or []

        if rows:
            (
                client.table("question_bookmarks")
                .delete()
                .eq("id", rows[0]["id"])
                .execute()
            )
            return BookmarkToggleResponse(
                bookmarked=False,
                question_id=question_id,
                bookmark_id=None,
            )

        insert_payload = {
            "student_id": student_id,
            "org_id": payload.org_id,
            "question_id": question_id,
            "exam": payload.exam,
            "note": payload.note,
        }
        inserted = (
            client.table("question_bookmarks").insert(insert_payload).execute()
        )
        bookmark_id = str(inserted.data[0]["id"]) if inserted.data else None

        return BookmarkToggleResponse(
            bookmarked=True,
            question_id=question_id,
            bookmark_id=bookmark_id,
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to toggle bookmark: {exc}",
        ) from exc


@router.get("/bookmarks", response_model=BookmarkListResponse)
def list_bookmarks(
    student_id: str = Query(..., min_length=1),
    exam: ExamCode | None = Query(default=None),
) -> BookmarkListResponse:
    """List saved bookmarks for a student joined with public.questions metadata."""
    cleaned_student_id = student_id.strip()

    try:
        client = get_supabase_client()
        query = (
            client.table("question_bookmarks")
            .select("id, student_id, org_id, question_id, exam, note, created_at")
            .eq("student_id", cleaned_student_id)
        )
        if exam:
            query = query.eq("exam", exam)

        res = query.order("created_at", desc=True).execute()
        bookmark_rows = res.data or []

        if not bookmark_rows:
            return BookmarkListResponse(total=0, items=[])

        typed_qids = list(
            {
                coerce_question_id(str(row["question_id"]))
                for row in bookmark_rows
                if row.get("question_id")
            }
        )

        question_map = {}
        if typed_qids:
            q_res = (
                client.table("questions")
                .select(PUBLIC_QUESTION_COLUMNS)
                .in_("id", typed_qids)
                .execute()
            )
            question_map = {
                str(q["id"]): row_to_question_public(q)
                for q in (q_res.data or [])
            }

        items = [
            BookmarkItem(
                id=str(row["id"]),
                student_id=str(row["student_id"]),
                org_id=row.get("org_id"),
                question_id=str(row["question_id"]),
                exam=str(row["exam"]),
                note=row.get("note"),
                created_at=str(row["created_at"]),
                question=question_map.get(str(row["question_id"])),
            )
            for row in bookmark_rows
        ]

        return BookmarkListResponse(total=len(items), items=items)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Failed to fetch bookmarks: {exc}",
        ) from exc
