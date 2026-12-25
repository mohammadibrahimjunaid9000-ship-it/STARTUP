export type ExamCode =
  | "TG_EAMCET"
  | "AP_EAMCET"
  | "JEE_MAIN"
  | "NEET"
  | "JEE_ADVANCED";

export interface HealthStatus {
  status: string;
  database: string;
  total_questions: number;
  exam_counts: Record<ExamCode, number>;
}

export interface ChapterCount {
  chapter: string;
  count: number;
}

export interface FilterMetadataResponse {
  exam: ExamCode;
  years: number[];
  shifts_by_year: Record<number, string[]>;
  subjects: string[];
  chapters_by_subject: Record<string, ChapterCount[]>;
}

export interface QuestionPublic {
  id: string;
  exam: ExamCode;
  year: number | null;
  shift: string | null;
  subject: string;
  chapter: string;
  topic: string | null;
  difficulty?: string | null;
  question_type: string;
  question_latex: string;
  options_json: Record<string, string> | null;
  image_url?: string | null;
  has_hint: boolean;
  has_video: boolean;
}

export interface PaginatedQuestionsResponse {
  total: number;
  limit: number;
  offset: number;
  items: QuestionPublic[];
}

export interface QuestionsQueryParams {
  exam: ExamCode;
  subject?: string;
  chapter?: string;
  topic?: string;
  year?: number;
  shift?: string;
  limit?: number;
  offset?: number;
}

export interface QuestionHintResponse {
  question_id: string;
  hint: string | null;
}

export interface GradeItemRequest {
  question_id: string;
  selected_option: string;
}

export interface GradeBatchRequest {
  exam: string;
  items: GradeItemRequest[];
  student_id?: string;
  mode?: string;
  year?: number | null;
  shift?: string | null;
  subject?: string | null;
  chapter?: string | null;
  duration_seconds?: number;
}

export interface GradeItemResult {
  question_id: string;
  is_correct: boolean;
  selected_option: string;
  correct_option: string;
  hint: string | null;
  video_url: string | null;
  marks_awarded: number;
}

export interface GradeBatchResponse {
  total_questions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  total_score: number;
  attempt_id?: string | null;
  results: GradeItemResult[];
}

export type AttemptFilter =
  | "all"
  | "attempted"
  | "unattempted"
  | "incorrect_only";

export interface AssembleCustomTestRequest {
  student_id: string;
  title: string;
  exam: ExamCode;
  subjects: string[];
  chapters: string[];
  years: number[];
  difficulties: string[];
  attempt_filter: AttemptFilter;
  question_count: number;
  duration_minutes: number | null;
}

export interface CustomTestConfig {
  subjects?: string[];
  chapters?: string[];
  years?: number[];
  difficulties?: string[];
  question_count?: number;
  actual_question_count?: number;
  attempt_filter?: AttemptFilter;
  recommended_duration_minutes?: number;
}

export interface CustomTestSummary {
  id: string;
  created_by: string;
  org_id: string | null;
  batch_id: string | null;
  title: string;
  exam: ExamCode;
  config_json: CustomTestConfig;
  question_ids: string[];
  duration_minutes: number;
  created_at: string | null;
}

export interface CustomTestDetailResponse {
  id: string | null;
  persisted: boolean;
  created_by: string;
  org_id: string | null;
  batch_id: string | null;
  title: string;
  exam: ExamCode;
  config_json: CustomTestConfig;
  question_ids: string[];
  duration_minutes: number;
  created_at: string | null;
  questions: QuestionPublic[];
}

export type DoubtSource =
  | "manual"
  | "incorrect_attempt"
  | "bookmark"
  | "pyq_practice"
  | "mock_test";

export type ReviewRating = "again" | "hard" | "good" | "easy";

export type DoubtSortMode = "due" | "fifo" | "lifo" | "difficulty" | "year";

export interface AddDoubtRequest {
  student_id: string;
  question_id: string;
  exam: ExamCode;
  subject?: string | null;
  chapter?: string | null;
  source: DoubtSource;
  note?: string | null;
}

export interface DoubtQueueQueryParams {
  student_id: string;
  exam?: ExamCode;
  due_only?: boolean;
  sort_by?: DoubtSortMode;
  subject?: string;
  chapter?: string;
  year?: number;
  difficulty?: string;
  status?: "active" | "mastered" | "all";
  source?: string;
}

export interface ReviewDoubtRequest {
  student_id: string;
  rating: ReviewRating;
}

export interface DoubtQueueItemResponse {
  id: string;
  student_id: string;
  org_id: string | null;
  batch_id: string | null;
  question_id: string;
  exam: ExamCode;
  subject: string | null;
  chapter: string | null;
  source: string;
  note: string | null;
  status: string;
  repetitions: number;
  interval_days: number;
  ease_factor: number;
  next_review_at: string;
  last_reviewed_at: string | null;
  created_at: string | null;
  difficulty: string | null;
  year: number | null;
  question: QuestionPublic | null;
}
