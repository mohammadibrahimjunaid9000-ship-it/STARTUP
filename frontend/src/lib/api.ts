import type {
  AddDoubtRequest,
  AssembleCustomTestRequest,
  CustomTestDetailResponse,
  CustomTestSummary,
  DoubtQueueItemResponse,
  DoubtQueueQueryParams,
  ExamCode,
  FilterMetadataResponse,
  GradeBatchRequest,
  GradeBatchResponse,
  HealthStatus,
  PaginatedQuestionsResponse,
  QuestionHintResponse,
  QuestionsQueryParams,
  ReviewDoubtRequest,
} from "@/types/exam";

export type { ExamCode, HealthStatus } from "@/types/exam";

export class ApiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
  "http://localhost:8000";

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      cache: "no-store",
      ...init,
      headers: {
        Accept: "application/json",
        ...init?.headers,
      },
    });
  } catch (err) {
    const reason =
      err instanceof Error ? err.message : "Network request failed";
    throw new ApiError(
      `Unable to reach FastAPI backend at ${API_BASE_URL}. Ensure the server is running and NEXT_PUBLIC_API_URL is configured. (${reason})`
    );
  }

  if (!response.ok) {
    let detail = `Backend returned HTTP ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string };
      if (body?.detail) {
        detail = body.detail;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiError(detail, response.status);
  }

  return (await response.json()) as T;
}

export async function fetchHealthStatus(): Promise<HealthStatus> {
  return requestJson<HealthStatus>("/health");
}

export async function fetchExamFilters(
  exam: ExamCode
): Promise<FilterMetadataResponse> {
  const search = new URLSearchParams({ exam });
  return requestJson<FilterMetadataResponse>(`/api/filters?${search.toString()}`);
}

export async function fetchQuestions(
  params: QuestionsQueryParams
): Promise<PaginatedQuestionsResponse> {
  const search = new URLSearchParams({ exam: params.exam });

  if (params.subject) search.set("subject", params.subject);
  if (params.chapter) search.set("chapter", params.chapter);
  if (params.topic) search.set("topic", params.topic);
  if (params.year !== undefined) search.set("year", String(params.year));
  if (params.shift) search.set("shift", params.shift);
  if (params.limit !== undefined) search.set("limit", String(params.limit));
  if (params.offset !== undefined) search.set("offset", String(params.offset));

  return requestJson<PaginatedQuestionsResponse>(
    `/api/questions?${search.toString()}`
  );
}

export async function fetchQuestionHint(
  questionId: string
): Promise<QuestionHintResponse> {
  return requestJson<QuestionHintResponse>(
    `/api/questions/${encodeURIComponent(questionId)}/hint`
  );
}

export async function gradeSubmission(
  payload: GradeBatchRequest
): Promise<GradeBatchResponse> {
  return requestJson<GradeBatchResponse>("/api/grade", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function assembleCustomTest(
  payload: AssembleCustomTestRequest
): Promise<CustomTestDetailResponse> {
  return requestJson<CustomTestDetailResponse>("/api/custom-tests/assemble", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function fetchCustomTests(
  studentId: string
): Promise<CustomTestSummary[]> {
  const search = new URLSearchParams({ student_id: studentId });
  return requestJson<CustomTestSummary[]>(
    `/api/custom-tests?${search.toString()}`
  );
}

export async function fetchCustomTestDetail(
  testId: string
): Promise<CustomTestDetailResponse> {
  return requestJson<CustomTestDetailResponse>(
    `/api/custom-tests/${encodeURIComponent(testId)}`
  );
}

export async function addToDoubtQueue(
  payload: AddDoubtRequest
): Promise<DoubtQueueItemResponse> {
  return requestJson<DoubtQueueItemResponse>("/api/doubt-queue", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
}

export async function fetchDoubtQueue(
  params: DoubtQueueQueryParams
): Promise<DoubtQueueItemResponse[]> {
  const search = new URLSearchParams({ student_id: params.student_id });

  if (params.exam) search.set("exam", params.exam);
  if (params.due_only !== undefined) {
    search.set("due_only", String(params.due_only));
  }
  if (params.sort_by) search.set("sort_by", params.sort_by);
  if (params.subject) search.set("subject", params.subject);
  if (params.chapter) search.set("chapter", params.chapter);
  if (params.year !== undefined) search.set("year", String(params.year));
  if (params.difficulty) search.set("difficulty", params.difficulty);
  if (params.status) search.set("status", params.status);
  if (params.source) search.set("source", params.source);

  return requestJson<DoubtQueueItemResponse[]>(
    `/api/doubt-queue?${search.toString()}`
  );
}

export async function reviewDoubtItem(
  itemId: string,
  payload: ReviewDoubtRequest
): Promise<DoubtQueueItemResponse> {
  return requestJson<DoubtQueueItemResponse>(
    `/api/doubt-queue/${encodeURIComponent(itemId)}/review`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    }
  );
}

export async function deleteDoubtItem(
  itemId: string,
  studentId: string
): Promise<{ deleted: boolean; id: string }> {
  const search = new URLSearchParams({ student_id: studentId });
  return requestJson<{ deleted: boolean; id: string }>(
    `/api/doubt-queue/${encodeURIComponent(itemId)}?${search.toString()}`,
    { method: "DELETE" }
  );
}
