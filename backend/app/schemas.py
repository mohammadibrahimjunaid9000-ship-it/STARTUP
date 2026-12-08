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
    results: list[GradeItemResult]
