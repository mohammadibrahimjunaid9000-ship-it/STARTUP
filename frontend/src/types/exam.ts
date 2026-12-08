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
  question_type: string;
  question_latex: string;
  options_json: Record<string, string> | null;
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
  results: GradeItemResult[];
}
