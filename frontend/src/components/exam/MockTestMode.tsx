"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bookmark,
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Play,
  RotateCcw,
  Trash2,
  XCircle,
} from "lucide-react";
import { MathText } from "@/components/MathText";
import { addToDoubtQueue, fetchQuestions, gradeSubmission } from "@/lib/api";
import { getOrCreateStudentId } from "@/lib/student";
import type {
  CustomTestDetailResponse,
  ExamCode,
  FilterMetadataResponse,
  GradeBatchResponse,
  QuestionPublic,
} from "@/types/exam";

interface MockTestModeProps {
  exam: ExamCode;
  examLabel: string;
  markingDetail: string;
  filters: FilterMetadataResponse;
  durationMinutes?: number;
  fullTestTarget?: number | null;
  initialCustomTest?: CustomTestDetailResponse | null;
  onExitCustomTest?: () => void;
}

type TestPhase = "lobby" | "active" | "submitted";

function formatTime(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
}

export function MockTestMode({
  exam,
  examLabel,
  markingDetail,
  filters,
  durationMinutes = 180,
  fullTestTarget = null,
  initialCustomTest = null,
  onExitCustomTest,
}: MockTestModeProps) {
  const [studentId] = useState<string>(() => getOrCreateStudentId());
  const effectiveDuration = initialCustomTest?.duration_minutes ?? durationMinutes;
  const activeExam = initialCustomTest?.exam ?? exam;

  const availableYears = useMemo(
    () =>
      filters.years.filter(
        (y) => (filters.shifts_by_year[y]?.length ?? 0) > 0
      ),
    [filters.years, filters.shifts_by_year]
  );

  const [selectedYear, setSelectedYear] = useState<number>(
    () => availableYears[0] ?? 0
  );
  const shiftsForYear = useMemo(
    () => filters.shifts_by_year[selectedYear] ?? [],
    [filters.shifts_by_year, selectedYear]
  );
  const [selectedShift, setSelectedShift] = useState<string>(
    () => filters.shifts_by_year[availableYears[0] ?? 0]?.[0] ?? ""
  );

  const [phase, setPhase] = useState<TestPhase>(() =>
    initialCustomTest ? "active" : "lobby"
  );
  const [questions, setQuestions] = useState<QuestionPublic[]>(
    () => initialCustomTest?.questions ?? []
  );
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [markedIds, setMarkedIds] = useState<Record<string, boolean>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(
    effectiveDuration * 60
  );
  const [doubtState, setDoubtState] = useState<
    Record<string, "saving" | "saved" | "error">
  >({});

  const [loading, setLoading] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GradeBatchResponse | null>(null);

  const handleYearChange = (year: number) => {
    setSelectedYear(year);
    const firstShift = filters.shifts_by_year[year]?.[0] ?? "";
    setSelectedShift(firstShift);
  };

  const handleStartTest = async () => {
    if (!selectedYear || !selectedShift) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetchQuestions({
        exam,
        year: selectedYear,
        shift: selectedShift,
        limit: 200,
        offset: 0,
      });
      if (res.items.length === 0) {
        setError("No questions found for the selected year and shift.");
        return;
      }
      setQuestions(res.items);
      setCurrentIndex(0);
      setAnswers({});
      setMarkedIds({});
      setResult(null);
      setSecondsLeft(durationMinutes * 60);
      setPhase("active");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load mock test."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSaveDoubt = async (q: QuestionPublic) => {
    setDoubtState((prev) => ({ ...prev, [q.id]: "saving" }));
    try {
      await addToDoubtQueue({
        student_id: studentId,
        question_id: q.id,
        exam: q.exam ?? activeExam,
        subject: q.subject,
        chapter: q.chapter,
        source: "mock_test",
      });
      setDoubtState((prev) => ({ ...prev, [q.id]: "saved" }));
    } catch {
      setDoubtState((prev) => ({ ...prev, [q.id]: "error" }));
    }
  };

  const handleSubmitTest = useCallback(async () => {
    if (submitting || questions.length === 0) return;
    setSubmitting(true);
    setError(null);
    try {
      const elapsedSeconds = Math.max(0, effectiveDuration * 60 - secondsLeft);
      const payload = {
        exam: activeExam,
        student_id: studentId,
        mode: initialCustomTest ? "custom_mock" : "mock",
        year: initialCustomTest ? null : selectedYear || null,
        shift: initialCustomTest ? null : selectedShift || null,
        duration_seconds: elapsedSeconds,
        items: questions.map((q) => ({
          question_id: q.id,
          selected_option: answers[q.id] ?? "",
        })),
      };
      const graded = await gradeSubmission(payload);
      setResult(graded);
      setPhase("submitted");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to submit mock test."
      );
    } finally {
      setSubmitting(false);
    }
  }, [
    submitting,
    questions,
    activeExam,
    studentId,
    initialCustomTest,
    selectedYear,
    selectedShift,
    effectiveDuration,
    secondsLeft,
    answers,
  ]);

  const submitRef = useRef(handleSubmitTest);
  useEffect(() => {
    submitRef.current = handleSubmitTest;
  }, [handleSubmitTest]);

  useEffect(() => {
    if (phase !== "active") return;
    const timer = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          void submitRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [phase]);

  const handleReset = () => {
    if (initialCustomTest && onExitCustomTest) {
      onExitCustomTest();
      return;
    }
    setPhase("lobby");
    setQuestions([]);
    setAnswers({});
    setMarkedIds({});
    setResult(null);
    setError(null);
  };

  // 1. LOBBY PHASE
  if (phase === "lobby") {
    return (
      <div className="max-w-3xl mx-auto border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 sm:p-8 space-y-6 rounded-none">
        <div className="space-y-1.5 pb-4 border-b border-neutral-200 dark:border-neutral-800">
          <p className="text-xs font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
            Full Shift Simulation
          </p>
          <h2 className="text-xl font-semibold tracking-tight">
            {examLabel} Timed Mock Test
          </h2>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            Select an official exam year and shift. Answers are graded strictly
            server-side upon submission.
          </p>
        </div>

        {/* Symmetric 3-Column Spec Strip */}
        <div className="grid grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
          <div className="bg-neutral-50 dark:bg-neutral-950 p-4 text-center space-y-1">
            <span className="block text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Duration
            </span>
            <span className="text-sm font-mono font-semibold">
              {durationMinutes} Mins
              {fullTestTarget ? ` · ${fullTestTarget} Qs` : ""}
            </span>
          </div>
          <div className="bg-neutral-50 dark:bg-neutral-950 p-4 text-center space-y-1">
            <span className="block text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Marking Scheme
            </span>
            <span className="text-sm font-mono font-semibold">
              {markingDetail}
            </span>
          </div>
          <div className="bg-neutral-50 dark:bg-neutral-950 p-4 text-center space-y-1">
            <span className="block text-[10px] font-mono uppercase tracking-wider text-neutral-500">
              Grading
            </span>
            <span className="text-sm font-mono font-semibold">Server-Side</span>
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="border border-red-500/40 bg-red-500/5 p-4 flex items-center gap-3 text-xs font-mono text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {availableYears.length === 0 ? (
          <p className="text-sm font-mono text-neutral-500">
            No shift-wise papers available for this exam.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor="mock-year"
                className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400"
              >
                Exam Year
              </label>
              <select
                id="mock-year"
                value={selectedYear}
                onChange={(e) => handleYearChange(Number(e.target.value))}
                className="w-full px-3 py-2.5 text-sm font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100"
              >
                {availableYears.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mock-shift"
                className="block text-xs font-mono uppercase tracking-wider text-neutral-600 dark:text-neutral-400"
              >
                Paper Shift
              </label>
              <select
                id="mock-shift"
                value={selectedShift}
                onChange={(e) => setSelectedShift(e.target.value)}
                className="w-full px-3 py-2.5 text-sm font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100"
              >
                {shiftsForYear.map((shift) => (
                  <option key={shift} value={shift}>
                    {shift}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        <button
          type="button"
          disabled={loading || !selectedYear || !selectedShift}
          onClick={() => void handleStartTest()}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-xs font-mono uppercase tracking-wider bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 disabled:opacity-40 transition-opacity rounded-none cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" />
          {loading ? "Loading Shift Paper..." : "Start Mock Test"}
        </button>
      </div>
    );
  }

  // 2. SUBMITTED / RESULTS PHASE
  if (phase === "submitted" && result) {
    const unattempted = result.total_questions - result.attempted;
    const accuracy =
      result.attempted > 0
        ? Math.round((result.correct / result.attempted) * 100)
        : 0;
    const elapsedSeconds = Math.max(0, durationMinutes * 60 - secondsLeft);
    const questionMap = new Map(questions.map((q) => [q.id, q]));

    return (
      <div className="space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-widest text-neutral-500">
              {examLabel} · {selectedYear} · {selectedShift}
            </p>
            <h2 className="text-xl font-semibold tracking-tight">
              Mock Test Score Summary
            </h2>
          </div>

          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 rounded-none cursor-pointer self-start sm:self-auto"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Choose Another Shift
          </button>
        </div>

        {/* Symmetric 4-Column Score Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800">
          <div className="bg-white dark:bg-neutral-900 p-5 space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Total Score
            </span>
            <p className="text-2xl font-semibold font-mono tabular-nums">
              {result.total_score}
            </p>
          </div>
          <div className="bg-white dark:bg-neutral-900 p-5 space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Accuracy
            </span>
            <p className="text-2xl font-semibold font-mono tabular-nums">
              {accuracy}%
            </p>
          </div>
          <div className="bg-white dark:bg-neutral-900 p-5 space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Breakdown (C / I / U)
            </span>
            <p className="text-xl font-semibold font-mono tabular-nums">
              <span className="text-emerald-600 dark:text-emerald-400">
                {result.correct}
              </span>
              {" / "}
              <span className="text-red-600 dark:text-red-400">
                {result.incorrect}
              </span>
              {" / "}
              <span className="text-neutral-500">{unattempted}</span>
            </p>
          </div>
          <div className="bg-white dark:bg-neutral-900 p-5 space-y-1">
            <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Time Taken
            </span>
            <p className="text-2xl font-semibold font-mono tabular-nums">
              {formatTime(elapsedSeconds)}
            </p>
          </div>
        </div>

        {/* Per-Question Solution Review */}
        <div className="space-y-4">
          <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-500">
            Solution Review ({result.results.length} Questions)
          </h3>

          {result.results.map((item, idx) => {
            const q = questionMap.get(item.question_id);
            const isBlank = !item.selected_option.trim();

            return (
              <article
                key={item.question_id}
                className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-mono font-semibold px-2 py-0.5 bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950">
                      Q{idx + 1}
                    </span>
                    {q && (
                      <span className="text-[11px] font-mono text-neutral-500">
                        {q.subject} · {q.chapter}
                      </span>
                    )}
                  </div>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-0.5 border ${
                      isBlank
                        ? "border-neutral-300 dark:border-neutral-700 text-neutral-500"
                        : item.is_correct
                          ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                          : "border-red-600/40 bg-red-500/10 text-red-700 dark:text-red-400"
                    }`}
                  >
                    {isBlank ? (
                      "Unattempted (0)"
                    ) : item.is_correct ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Correct (+{item.marks_awarded})
                      </>
                    ) : (
                      <>
                        <XCircle className="w-3.5 h-3.5" />
                        Incorrect ({item.marks_awarded})
                      </>
                    )}
                  </span>
                </div>

                {q && (
                  <div className="space-y-2">
                    <div className="text-sm text-neutral-900 dark:text-neutral-100">
                      <MathText text={q.question_latex} />
                    </div>
                    {q.image_url && (
                      <div className="border border-neutral-200 dark:border-neutral-800 bg-white p-2 inline-block max-w-full">
                        <img
                          src={q.image_url}
                          alt="Question diagram"
                          className="max-h-72 w-auto object-contain"
                          loading="lazy"
                        />
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-4 text-xs font-mono pt-2">
                  <span>
                    Your Answer:{" "}
                    <strong>{item.selected_option || "—"}</strong>
                  </span>
                  <span className="text-emerald-700 dark:text-emerald-400">
                    Correct Answer: <strong>{item.correct_option}</strong>
                  </span>
                  {q && (
                    <button
                      type="button"
                      disabled={doubtState[q.id] === "saving"}
                      onClick={() => void handleSaveDoubt(q)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 border text-[11px] font-mono uppercase tracking-wider cursor-pointer disabled:opacity-50 ${
                        doubtState[q.id] === "saved"
                          ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : doubtState[q.id] === "error"
                            ? "border-red-600/40 bg-red-500/10 text-red-700 dark:text-red-300"
                            : "border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                      }`}
                    >
                      <BookmarkPlus className="w-3 h-3" />
                      {doubtState[q.id] === "saving"
                        ? "Saving..."
                        : doubtState[q.id] === "saved"
                          ? "Saved to Doubt Queue"
                          : doubtState[q.id] === "error"
                            ? "Retry Doubt"
                            : "Save to Doubt Queue"}
                    </button>
                  )}
                  {item.video_url && (
                    <a
                      href={item.video_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 hover:underline"
                    >
                      <span>Video Solution</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                </div>

                {item.hint && (
                  <div className="border border-amber-500/30 bg-amber-500/5 p-3 text-xs">
                    <MathText text={item.hint} />
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </div>
    );
  }

  // 3. ACTIVE MOCK TEST ARENA
  const currentQuestion = questions[currentIndex];
  const optionEntries = currentQuestion?.options_json
    ? Object.entries(currentQuestion.options_json).sort(([a], [b]) =>
        a.localeCompare(b)
      )
    : [];
  const qType = currentQuestion?.question_type.toUpperCase() ?? "";
  const isNumerical =
    !currentQuestion?.options_json ||
    optionEntries.length === 0 ||
    qType === "NUMERICAL" ||
    qType === "INTEGER";
  const currentAnswer = currentQuestion
    ? answers[currentQuestion.id] ?? ""
    : "";
  const isMarked = currentQuestion
    ? Boolean(markedIds[currentQuestion.id])
    : false;

  const answeredCount = questions.filter((q) => Boolean(answers[q.id]?.trim())).length;
  const markedCount = questions.filter((q) => Boolean(markedIds[q.id])).length;
  const answeredAndMarkedCount = questions.filter(
    (q) => Boolean(answers[q.id]?.trim()) && Boolean(markedIds[q.id])
  ).length;

  return (
    <div className="space-y-4">
      {/* Sticky Arena Top Bar */}
      <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <p className="text-[11px] font-mono uppercase tracking-wider text-neutral-500">
            {examLabel} · {selectedYear} · {selectedShift} · {markingDetail}
          </p>
          <p className="text-xs font-mono">
            Question {currentIndex + 1} of {questions.length}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-mono font-semibold border ${
              secondsLeft <= 120
                ? "border-red-600/40 bg-red-500/10 text-red-700 dark:text-red-400"
                : secondsLeft <= 600
                  ? "border-amber-600/40 bg-amber-500/10 text-amber-700 dark:text-amber-400"
                  : "border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950"
            }`}
          >
            <Clock className="w-4 h-4" />
            <span className="tabular-nums">{formatTime(secondsLeft)}</span>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmitTest()}
            className="px-4 py-2 text-xs font-mono uppercase tracking-wider bg-emerald-700 text-white hover:bg-emerald-800 disabled:opacity-50 transition-colors rounded-none cursor-pointer"
          >
            {submitting ? "Submitting..." : "Submit Test"}
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-500/5 p-4 flex items-center gap-3 text-xs font-mono text-red-700 dark:text-red-300"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Main 2-Column Arena */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Active Question */}
        {currentQuestion && (
          <section className="lg:col-span-8 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-mono font-semibold px-2 py-0.5 bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950">
                  Q{currentIndex + 1}
                </span>
                <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                  {isNumerical ? "Numerical" : "MCQ"}
                </span>
                <span className="text-xs font-mono text-neutral-500">
                  {currentQuestion.subject} · {currentQuestion.chapter}
                </span>
              </div>
              {isMarked && (
                <span className="text-[11px] font-mono uppercase tracking-wider px-2 py-0.5 border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400">
                  Marked for Review
                </span>
              )}
            </div>

            <div className="text-sm sm:text-[15px] text-neutral-900 dark:text-neutral-100 min-h-[80px] space-y-3">
              <MathText text={currentQuestion.question_latex} />
              {currentQuestion.image_url && (
                <div className="border border-neutral-200 dark:border-neutral-800 bg-white p-2 inline-block max-w-full">
                  <img
                    src={currentQuestion.image_url}
                    alt="Question diagram"
                    className="max-h-80 w-auto object-contain"
                    loading="lazy"
                  />
                </div>
              )}
            </div>

            {isNumerical ? (
              <div className="space-y-2">
                <label className="block text-xs font-mono uppercase tracking-wider text-neutral-500">
                  Numerical Answer
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={currentAnswer}
                  onChange={(e) =>
                    setAnswers((prev) => ({
                      ...prev,
                      [currentQuestion.id]: e.target.value,
                    }))
                  }
                  placeholder="Enter numeric value (e.g. 42 or 3.14)..."
                  className="w-full sm:w-72 px-3 py-2 text-sm font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100"
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {optionEntries.map(([key, value]) => {
                  const isSelected = currentAnswer === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() =>
                        setAnswers((prev) => ({
                          ...prev,
                          [currentQuestion.id]: key,
                        }))
                      }
                      className={`text-left p-3 border rounded-none flex items-start gap-3 transition-colors cursor-pointer ${
                        isSelected
                          ? "border-neutral-900 dark:border-neutral-100 bg-neutral-900/5 dark:bg-neutral-100/10"
                          : "border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/50 hover:border-neutral-400 dark:hover:border-neutral-600"
                      }`}
                    >
                      <span
                        className={`w-6 h-6 shrink-0 flex items-center justify-center text-xs font-mono font-semibold border ${
                          isSelected
                            ? "bg-neutral-900 text-neutral-50 border-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 dark:border-neutral-100"
                            : "border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400"
                        }`}
                      >
                        {key}
                      </span>
                      <span className="text-sm pt-0.5">
                        <MathText text={value} />
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Controls */}
            <div className="pt-4 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setAnswers((prev) => {
                      const next = { ...prev };
                      delete next[currentQuestion.id];
                      return next;
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Clear
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setMarkedIds((prev) => ({
                      ...prev,
                      [currentQuestion.id]: !prev[currentQuestion.id],
                    }))
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border cursor-pointer ${
                    isMarked
                      ? "border-amber-600 bg-amber-500/10 text-amber-800 dark:text-amber-300"
                      : "border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  {isMarked ? "Unmark" : "Mark for Review"}
                </button>

                {currentQuestion && (
                  <button
                    type="button"
                    disabled={doubtState[currentQuestion.id] === "saving"}
                    onClick={() => void handleSaveDoubt(currentQuestion)}
                    className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono uppercase tracking-wider border cursor-pointer disabled:opacity-50 ${
                      doubtState[currentQuestion.id] === "saved"
                        ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                        : doubtState[currentQuestion.id] === "error"
                          ? "border-red-600/40 bg-red-500/10 text-red-700 dark:text-red-300"
                          : "border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    }`}
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    {doubtState[currentQuestion.id] === "saving"
                      ? "Saving..."
                      : doubtState[currentQuestion.id] === "saved"
                        ? "Saved to Doubt Queue"
                        : doubtState[currentQuestion.id] === "error"
                          ? "Retry Doubt"
                          : "Save to Doubt Queue"}
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                  className="inline-flex items-center gap-1 px-3 py-2 text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Prev
                </button>
                <button
                  type="button"
                  disabled={currentIndex >= questions.length - 1}
                  onClick={() =>
                    setCurrentIndex((i) =>
                      Math.min(questions.length - 1, i + 1)
                    )
                  }
                  className="inline-flex items-center gap-1 px-4 py-2 text-xs font-mono uppercase tracking-wider bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  Next
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Right: Question Palette */}
        <aside className="lg:col-span-4 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-neutral-200 dark:border-neutral-800">
            <h3 className="text-xs font-mono uppercase tracking-widest text-neutral-500">
              Question Palette
            </h3>
            <span className="text-xs font-mono tabular-nums text-neutral-500">
              {answeredCount}/{questions.length}
            </span>
          </div>

          <div className="grid grid-cols-5 gap-1.5 max-h-[380px] overflow-y-auto pr-1">
            {questions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = Boolean(answers[q.id]?.trim());
              const marked = Boolean(markedIds[q.id]);

              let cellStyle =
                "border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 text-neutral-700 dark:text-neutral-300";

              if (isAnswered && marked) {
                cellStyle =
                  "border-indigo-600 bg-indigo-500/15 text-indigo-800 dark:text-indigo-300 font-semibold";
              } else if (isAnswered) {
                cellStyle =
                  "border-emerald-600 bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 font-semibold";
              } else if (marked) {
                cellStyle =
                  "border-amber-600 bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold";
              }

              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setCurrentIndex(idx)}
                  className={`h-9 text-xs font-mono tabular-nums border rounded-none transition-all cursor-pointer ${cellStyle} ${
                    isCurrent
                      ? "ring-2 ring-neutral-900 dark:ring-neutral-100"
                      : ""
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>

          <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 grid grid-cols-2 gap-2 text-[11px] font-mono text-neutral-600 dark:text-neutral-400">
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 border border-emerald-600 bg-emerald-500/15 inline-block shrink-0" />
              <span>Answered ({answeredCount})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 border border-amber-600 bg-amber-500/15 inline-block shrink-0" />
              <span>Marked ({markedCount})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 border border-indigo-600 bg-indigo-500/15 inline-block shrink-0" />
              <span>Ans &amp; Marked ({answeredAndMarkedCount})</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="w-3 h-3 border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 inline-block shrink-0" />
              <span>
                Unanswered ({questions.length - answeredCount})
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
