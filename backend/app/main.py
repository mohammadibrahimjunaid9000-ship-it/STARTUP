"""FastAPI entrypoint and live database health check."""

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.db import get_supabase_client
from app.routers import analytics, bookmarks, custom_tests, doubt_queue, questions

EXAMS: tuple[str, ...] = (
    "TG_EAMCET",
    "AP_EAMCET",
    "JEE_MAIN",
    "NEET",
    "JEE_ADVANCED",
)

app = FastAPI(
    title="PYQ Practice & Mock Engine API",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(questions.router, prefix="/api")
app.include_router(bookmarks.router, prefix="/api")
app.include_router(analytics.router, prefix="/api")
app.include_router(custom_tests.router, prefix="/api")
app.include_router(doubt_queue.router, prefix="/api")


@app.get("/health")
def health_check() -> dict[str, object]:
    """Query public.questions in Supabase for live total and per-exam counts."""
    try:
        client = get_supabase_client()

        total_res = (
            client.table("questions")
            .select("id", count="exact")
            .limit(1)
            .execute()
        )
        total_questions = total_res.count or 0

        exam_counts: dict[str, int] = {}
        for exam in EXAMS:
            exam_res = (
                client.table("questions")
                .select("id", count="exact")
                .eq("exam", exam)
                .limit(1)
                .execute()
            )
            exam_counts[exam] = exam_res.count or 0

        return {
            "status": "ok",
            "database": "connected",
            "total_questions": total_questions,
            "exam_counts": exam_counts,
        }
    except Exception as exc:
        raise HTTPException(
            status_code=503,
            detail=f"Database health check failed: {exc}",
        ) from exc
