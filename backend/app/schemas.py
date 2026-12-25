"""Pydantic v2 schemas for PYQ filtering, question delivery, and grading."""

from typing import Literal

from pydantic import BaseModel, Field

ExamCode = Literal[
    "TG_EAMCET",
    "AP_EAMCET",
    "JEE_MAIN",
    "NEET",
    "JEE_ADVANCED",
]


class ChapterCount(BaseModel):
    """Chapter name and live question count."""

    chapter: str
    count: int


class FilterMetadataResponse(BaseModel):
    """Live filter metadata for a given exam."""

    exam: ExamCode
    years: list[int]
    shifts_by_year: dict[int, list[str]]
    subjects: list[str]
    chapters_by_subject: dict[str, list[ChapterCount]]


class QuestionPublic(BaseModel):
    """Public question representation without correct_option."""

    id: str
    exam: ExamCode
    year: int | None = None
    shift: str | None = None
    subject: str
    chapter: str
    topic: str | None = None
    question_type: str
    question_latex: str
    options_json: dict[str, str] | None = None
    image_url: str | None = None
    has_hint: bool
    has_video: bool


class PaginatedQuestionsResponse(BaseModel):
    """Paginated list of public questions."""

    total: int
    limit: int
    offset: int
    items: list[QuestionPublic]


class QuestionHintResponse(BaseModel):
    """Conceptual hint response for a single question."""

    question_id: str
    hint: str | None = None


class GradeItemRequest(BaseModel):
    """Single answer submission item."""

    question_id: str
    selected_option: str = ""


class GradeBatchRequest(BaseModel):
    """Batch grading request for practice check or mock test submission."""

    exam: str
    items: list[GradeItemRequest] = Field(default_factory=list)
    student_id: str | None = None
    org_id: str | None = None
    batch_id: str | None = None
    mode: str = "practice"
    year: int | None = None
    shift: str | None = None
    subject: str | None = None
    chapter: str | None = None
    duration_seconds: int | None = None


class GradeItemResult(BaseModel):
    """Graded result for a single submitted question."""

    question_id: str
    is_correct: bool
    selected_option: str
    correct_option: str
    hint: str | None = None
    video_url: str | None = None
    marks_awarded: float


class GradeBatchResponse(BaseModel):
    """Aggregate grading summary and per-question results."""

    total_questions: int
    attempted: int
    correct: int
    incorrect: int
    total_score: float
    attempt_id: str | None = None
    results: list[GradeItemResult]


class BookmarkToggleRequest(BaseModel):
    """Request payload to add or remove a question bookmark."""

    student_id: str = Field(..., min_length=1)
    question_id: str = Field(..., min_length=1)
    exam: str = Field(..., min_length=1)
    note: str | None = None
    org_id: str | None = None


class BookmarkToggleResponse(BaseModel):
    """Result of toggling a question bookmark."""

    bookmarked: bool
    question_id: str
    bookmark_id: str | None = None


class BookmarkItem(BaseModel):
    """Saved bookmark enriched with public question metadata."""

    id: str
    student_id: str
    org_id: str | None = None
    question_id: str
    exam: str
    note: str | None = None
    created_at: str
    question: QuestionPublic | None = None


class BookmarkListResponse(BaseModel):
    """List of bookmarks for a student."""

    total: int
    items: list[BookmarkItem]


class ChapterAnalyticsItem(BaseModel):
    """Aggregated performance metrics for a single (exam, subject, chapter) tuple."""

    exam: str
    subject: str
    chapter: str
    attempted: int
    correct: int
    incorrect: int
    accuracy_pct: float
    net_score: float


class AnalyticsResponse(BaseModel):
    """Post-test analytics summary, chapter breakdown, mistakes, and remarks."""

    student_id: str
    exam: str | None = None
    total_attempts: int
    total_questions_attempted: int
    overall_accuracy_pct: float
    total_score: float
    avg_time_per_question_sec: float
    chapter_breakdown: list[ChapterAnalyticsItem]
    wrong_question_ids: list[str]
    remarks: list[str]
