"use client";

import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Lightbulb,
  Search,
  XCircle,
} from "lucide-react";
import { MathText } from "@/components/MathText";
import {
  addToDoubtQueue,
  fetchQuestionHint,
  fetchQuestions,
  gradeSubmission,
} from "@/lib/api";
import { getOrCreateStudentId } from "@/lib/student";
import type {
  ExamCode,
  FilterMetadataResponse,
  GradeItemResult,
  QuestionPublic,
} from "@/types/exam";

interface PracticeModeProps {
  exam: ExamCode;
  markingDetail: string;
  filters: FilterMetadataResponse;
}

const PAGE_SIZE = 10;

export function PracticeMode({
  exam,
  markingDetail,
  filters,
}: PracticeModeProps) {
  const [selectedSubject, setSelectedSubject] = useState<string>(
    () => filters.subjects[0] ?? ""
  );
  const [chapterQuery, setChapterQuery] = useState<string>("");

  const chaptersForSubject = useMemo(
    () => filters.chapters_by_subject[selectedSubject] ?? [],
    [filters.chapters_by_subject, selectedSubject]
  );

  const filteredChapters = useMemo(() => {
    const q = chapterQuery.trim().toLowerCase();
    if (!q) return chaptersForSubject;
    return chaptersForSubject.filter((c) =>
      c.chapter.toLowerCase().includes(q)
    );
  }, [chaptersForSubject, chapterQuery]);

  const [selectedChapter, setSelectedChapter] = useState<string>(
    () => filters.chapters_by_subject[filters.subjects[0] ?? ""]?.[0]?.chapter ?? ""
  );

  const [offset, setOffset] = useState<number>(0);
  const [questions, setQuestions] = useState<QuestionPublic[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [selections, setSelections] = useState<Record<string, string>>({});
  const [graded, setGraded] = useState<Record<string, GradeItemResult>>({});
  const [checkingId, setCheckingId] = useState<string | null>(null);

  const [hints, setHints] = useState<Record<string, string | null>>({});
  const [loadingHintId, setLoadingHintId] = useState<string | null>(null);
  const [studentId] = useState<string>(() => getOrCreateStudentId());
  const [doubtState, setDoubtState] = useState<
    Record<string, "saving" | "saved" | "error">
  >({});

  const handleSubjectChange = (subject: string) => {
    setSelectedSubject(subject);
    setChapterQuery("");
    const firstChapter =
      filters.chapters_by_subject[subject]?.[0]?.chapter ?? "";
    setSelectedChapter(firstChapter);
    setOffset(0);
  };

  const handleChapterChange = (chapter: string) => {
    setSelectedChapter(chapter);
    setOffset(0);
  };

  useEffect(() => {
    if (!selectedSubject || !selectedChapter) {
      setQuestions([]);
      setTotal(0);
      setLoading(false);
      return;
    }
    let active = true;

    fetchQuestions({
      exam,
      subject: selectedSubject,
      chapter: selectedChapter,
      limit: PAGE_SIZE,
      offset,
    })
      .then((res) => {
        if (!active) return;
        setQuestions(res.items);
        setTotal(res.total);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setQuestions([]);
        setTotal(0);
        setError(
          err instanceof Error ? err.message : "Failed to load questions."
        );
      })
      .finally(() => {
        if (active) {
          setLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [exam, selectedSubject, selectedChapter, offset]);

  const triggerFetchPage = (nextOffset: number) => {
    setLoading(true);
    setError(null);
    setOffset(nextOffset);
  };

  const handleCheckAnswer = async (q: QuestionPublic) => {
    const selected = selections[q.id]?.trim();
    if (!selected) return;

    setCheckingId(q.id);
    try {
      const res = await gradeSubmission({
        exam,
        student_id: studentId,
        mode: "practice",
        items: [{ question_id: q.id, selected_option: selected }],
      });
      const result = res.results[0];
      if (result) {
        setGraded((prev) => ({ ...prev, [q.id]: result }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to check answer.");
    } finally {
      setCheckingId(null);
    }
  };

  const handleToggleHint = async (questionId: string) => {
    if (questionId in hints) {
      setHints((prev) => {
        const next = { ...prev };
        delete next[questionId];
        return next;
      });
      return;
    }

    setLoadingHintId(questionId);
    try {
      const res = await fetchQuestionHint(questionId);
      setHints((prev) => ({ ...prev, [questionId]: res.hint }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to fetch hint.");
    } finally {
      setLoadingHintId(null);
    }
  };

  const handleSaveDoubt = async (q: QuestionPublic) => {
    setDoubtState((prev) => ({ ...prev, [q.id]: "saving" }));
    try {
      await addToDoubtQueue({
        student_id: studentId,
        question_id: q.id,
        exam,
        subject: q.subject,
        chapter: q.chapter,
        source: "pyq_practice",
      });
      setDoubtState((prev) => ({ ...prev, [q.id]: "saved" }));
    } catch {
      setDoubtState((prev) => ({ ...prev, [q.id]: "error" }));
    }
  };

  const startIndex = total === 0 ? 0 : offset + 1;
  const endIndex = Math.min(offset + PAGE_SIZE, total);
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_SIZE < total;

  return (
    <div className="space-y-6">
      {/* Subject Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-neutral-200 dark:border-neutral-800">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400 mr-2">
            Subject:
          </span>
          {filters.subjects.map((subject) => {
            const active = subject === selectedSubject;
            return (
              <button
                key={subject}
                type="button"
                onClick={() => {
                  if (subject !== selectedSubject) {
                    setLoading(true);
                    handleSubjectChange(subject);
                  }
                }}
                className={`px-3.5 py-1.5 text-xs font-mono uppercase tracking-wider border rounded-none transition-colors cursor-pointer ${
                  active
                    ? "bg-neutral-900 text-neutral-50 border-neutral-900 dark:bg-neutral-100 dark:text-neutral-950 dark:border-neutral-100 font-semibold"
                    : "bg-white dark:bg-neutral-900 text-neutral-700 dark:text-neutral-300 border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                }`}
              >
                {subject}
              </button>
            );
          })}
        </div>

        <span className="text-[11px] font-mono uppercase tracking-wider px-2.5 py-1 border border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
          {markingDetail}
        </span>
      </div>

      {/* Main 2-Column Practice Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Sidebar: Chapter List */}
        <aside className="lg:col-span-4 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 rounded-none">
          <div className="p-3.5 border-b border-neutral-200 dark:border-neutral-800 space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                Chapters ({chaptersForSubject.length})
              </h2>
            </div>
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={chapterQuery}
                onChange={(e) => setChapterQuery(e.target.value)}
                placeholder="Filter chapters..."
                className="w-full pl-8 pr-3 py-1.5 text-xs bg-neutral-50 dark:bg-neutral-950 border border-neutral-200 dark:border-neutral-800 rounded-none focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100"
              />
            </div>
          </div>

          <div className="max-h-[540px] overflow-y-auto divide-y divide-neutral-100 dark:divide-neutral-800">
            {filteredChapters.length === 0 ? (
              <p className="p-4 text-xs text-neutral-500 font-mono">
                No matching chapters.
              </p>
            ) : (
              filteredChapters.map((item) => {
                const isActive = item.chapter === selectedChapter;
                return (
                  <button
                    key={item.chapter}
                    type="button"
                    onClick={() => {
                      if (item.chapter !== selectedChapter) {
                        setLoading(true);
                        handleChapterChange(item.chapter);
                      }
                    }}
                    className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                      isActive
                        ? "bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950"
                        : "hover:bg-neutral-50 dark:hover:bg-neutral-800/70 text-neutral-800 dark:text-neutral-200"
                    }`}
                  >
                    <span className="text-xs font-medium leading-snug">
                      {item.chapter}
                    </span>
                    <span
                      className={`text-[11px] font-mono tabular-nums px-1.5 py-0.5 border shrink-0 ${
                        isActive
                          ? "border-neutral-700 dark:border-neutral-300 text-neutral-200 dark:text-neutral-800"
                          : "border-neutral-200 dark:border-neutral-700 text-neutral-500 dark:text-neutral-400"
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Right Workspace: Questions */}
        <section className="lg:col-span-8 space-y-4">
          {/* Top Bar */}
          <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-none">
            <div className="space-y-0.5">
              <p className="text-xs font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                {selectedSubject}
              </p>
              <h3 className="text-sm font-semibold text-neutral-900 dark:text-neutral-100">
                {selectedChapter || "Select a chapter"}
              </h3>
            </div>
            <div className="flex items-center gap-3 self-start sm:self-auto">
              <span className="text-xs font-mono tabular-nums text-neutral-500 dark:text-neutral-400">
                {total > 0 ? `${startIndex}–${endIndex} of ${total}` : "0 Qs"}
              </span>
              <div className="flex items-center border border-neutral-300 dark:border-neutral-700">
                <button
                  type="button"
                  disabled={!hasPrev || loading}
                  onClick={() => triggerFetchPage(Math.max(0, offset - PAGE_SIZE))}
                  className="p-1.5 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={!hasNext || loading}
                  onClick={() => triggerFetchPage(offset + PAGE_SIZE)}
                  className="p-1.5 border-l border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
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

          {loading ? (
            <div className="space-y-4">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-4 animate-pulse"
                >
                  <div className="h-4 w-48 bg-neutral-200 dark:bg-neutral-800" />
                  <div className="h-16 w-full bg-neutral-200 dark:bg-neutral-800" />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="h-10 bg-neutral-200 dark:bg-neutral-800" />
                    <div className="h-10 bg-neutral-200 dark:bg-neutral-800" />
                  </div>
                </div>
              ))}
            </div>
          ) : questions.length === 0 ? (
            <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 text-center text-sm text-neutral-500">
              No questions found for this chapter.
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, idx) => {
                const selectedOpt = selections[q.id] ?? "";
                const grade = graded[q.id];
                const optionEntries = q.options_json
                  ? Object.entries(q.options_json).sort(([a], [b]) =>
                      a.localeCompare(b)
                    )
                  : [];
                const qType = q.question_type.toUpperCase();
                const isNumerical =
                  !q.options_json ||
                  optionEntries.length === 0 ||
                  qType === "NUMERICAL" ||
                  qType === "INTEGER";
                const hintVisible = q.id in hints;
                const hintText = hints[q.id];

                return (
                  <article
                    key={q.id}
                    className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 sm:p-6 space-y-5 rounded-none"
                  >
                    {/* Metadata Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono font-semibold px-2 py-0.5 bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950">
                          Q{offset + idx + 1}
                        </span>
                        <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                          {isNumerical ? "Numerical" : "MCQ"}
                        </span>
                        {q.year && (
                          <span className="text-[11px] font-mono px-2 py-0.5 border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                            {q.year}
                          </span>
                        )}
                        {q.shift && (
                          <span className="text-[11px] font-mono px-2 py-0.5 border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                            {q.shift}
                          </span>
                        )}
                        {q.topic && (
                          <span className="text-[11px] font-mono px-2 py-0.5 bg-neutral-100 dark:bg-neutral-800 text-neutral-600 dark:text-neutral-400">
                            {q.topic}
                          </span>
                        )}
                      </div>

                      {grade && (
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-mono font-semibold px-2.5 py-0.5 border ${
                            grade.is_correct
                              ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                              : "border-red-600/40 bg-red-500/10 text-red-700 dark:text-red-400"
                          }`}
                        >
                          {grade.is_correct ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <XCircle className="w-3.5 h-3.5" />
                          )}
                          {grade.is_correct
                            ? `Correct (+${grade.marks_awarded})`
                            : `Incorrect (${grade.marks_awarded})`}
                        </span>
                      )}
                    </div>

                    {/* Question Stem */}
                    <div className="text-sm sm:text-[15px] text-neutral-900 dark:text-neutral-100 space-y-3">
                      <MathText text={q.question_latex} />
                      {q.image_url && (
                        <div className="border border-neutral-200 dark:border-neutral-800 bg-white p-2 inline-block max-w-full">
                          <img
                            src={q.image_url}
                            alt="Question diagram"
                            className="max-h-80 w-auto object-contain"
                            loading="lazy"
                          />
                        </div>
                      )}
                    </div>

                    {/* Options or Numerical Input */}
                    {isNumerical ? (
                      <div className="space-y-2">
                        <label className="block text-xs font-mono uppercase tracking-wider text-neutral-500">
                          Numerical Answer
                        </label>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={selectedOpt}
                          onChange={(e) =>
                            setSelections((prev) => ({
                              ...prev,
                              [q.id]: e.target.value,
                            }))
                          }
                          placeholder="Enter numeric value (e.g. 42 or 3.14)..."
                          className="w-full sm:w-72 px-3 py-2 text-sm font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100"
                        />
                        {grade && !grade.is_correct && (
                          <p className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                            Correct Answer: {grade.correct_option}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {optionEntries.map(([key, value]) => {
                          const isSelected = selectedOpt === key;
                          const isCorrectOption =
                            grade &&
                            grade.correct_option.trim().toLowerCase() ===
                              key.trim().toLowerCase();
                          const isWrongSelected =
                            grade && isSelected && !grade.is_correct;

                          let styleClass =
                            "border-neutral-200 dark:border-neutral-800 bg-neutral-50/50 dark:bg-neutral-950/50 hover:border-neutral-400 dark:hover:border-neutral-600";

                          if (isCorrectOption) {
                            styleClass =
                              "border-emerald-600 bg-emerald-500/10 text-emerald-900 dark:text-emerald-200";
                          } else if (isWrongSelected) {
                            styleClass =
                              "border-red-600 bg-red-500/10 text-red-900 dark:text-red-200";
                          } else if (isSelected) {
                            styleClass =
                              "border-neutral-900 dark:border-neutral-100 bg-neutral-900/5 dark:bg-neutral-100/10";
                          }

                          return (
                            <button
                              key={key}
                              type="button"
                              onClick={() =>
                                setSelections((prev) => ({
                                  ...prev,
                                  [q.id]: key,
                                }))
                              }
                              className={`text-left p-3 border rounded-none flex items-start gap-3 transition-colors cursor-pointer ${styleClass}`}
                            >
                              <span
                                className={`w-6 h-6 shrink-0 flex items-center justify-center text-xs font-mono font-semibold border ${
                                  isCorrectOption
                                    ? "bg-emerald-600 text-white border-emerald-600"
                                    : isWrongSelected
                                      ? "bg-red-600 text-white border-red-600"
                                      : isSelected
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

                    {/* Action Bar */}
                    <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <button
                          type="button"
                          disabled={!selectedOpt.trim() || checkingId === q.id}
                          onClick={() => void handleCheckAnswer(q)}
                          className="px-4 py-2 text-xs font-mono uppercase tracking-wider bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity rounded-none cursor-pointer"
                        >
                          {checkingId === q.id ? "Checking..." : "Check Answer"}
                        </button>

                        <button
                          type="button"
                          disabled={loadingHintId === q.id}
                          onClick={() => void handleToggleHint(q.id)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 transition-colors rounded-none cursor-pointer"
                        >
                          <Lightbulb className="w-3.5 h-3.5" />
                          {loadingHintId === q.id
                            ? "Loading..."
                            : hintVisible
                              ? "Hide Hint"
                              : "Hint"}
                        </button>

                        <button
                          type="button"
                          disabled={doubtState[q.id] === "saving"}
                          onClick={() => void handleSaveDoubt(q)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border transition-colors rounded-none cursor-pointer disabled:opacity-50 ${
                            doubtState[q.id] === "saved"
                              ? "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                              : doubtState[q.id] === "error"
                                ? "border-red-600/40 bg-red-500/10 text-red-700 dark:text-red-300"
                                : "border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                          }`}
                        >
                          <BookmarkPlus className="w-3.5 h-3.5" />
                          {doubtState[q.id] === "saving"
                            ? "Saving..."
                            : doubtState[q.id] === "saved"
                              ? "Saved to Doubt Queue"
                              : doubtState[q.id] === "error"
                                ? "Retry Save Doubt"
                                : "Save to Doubt Queue"}
                        </button>
                      </div>

                      {grade?.video_url && (
                        <a
                          href={grade.video_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-neutral-700 dark:text-neutral-300 hover:underline"
                        >
                          <span>Video Solution</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    {/* Hint Box */}
                    {hintVisible && (
                      <div className="border border-amber-500/40 bg-amber-500/5 p-4 text-xs sm:text-sm space-y-1">
                        <p className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-400 font-semibold">
                          Conceptual Hint
                        </p>
                        {hintText ? (
                          <MathText text={hintText} />
                        ) : (
                          <p className="text-neutral-500 font-mono text-xs">
                            No hint available yet for this question.
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Bottom Pagination */}
          {total > PAGE_SIZE && (
            <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 px-4 py-3 flex items-center justify-between">
              <button
                type="button"
                disabled={!hasPrev || loading}
                onClick={() => triggerFetchPage(Math.max(0, offset - PAGE_SIZE))}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Previous
              </button>
              <span className="text-xs font-mono tabular-nums text-neutral-500">
                {startIndex}–{endIndex} of {total}
              </span>
              <button
                type="button"
                disabled={!hasNext || loading}
                onClick={() => triggerFetchPage(offset + PAGE_SIZE)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
