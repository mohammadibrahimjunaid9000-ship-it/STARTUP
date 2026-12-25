"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Brain,
  Clock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { MathText } from "@/components/MathText";
import {
  deleteDoubtItem,
  fetchDoubtQueue,
  reviewDoubtItem,
} from "@/lib/api";
import { getOrCreateStudentId } from "@/lib/student";
import type {
  DoubtQueueItemResponse,
  DoubtSortMode,
  ExamCode,
  FilterMetadataResponse,
  ReviewRating,
} from "@/types/exam";

interface DoubtQueueViewProps {
  exam: ExamCode;
  filters: FilterMetadataResponse;
}

const SORT_OPTIONS: ReadonlyArray<{ value: DoubtSortMode; label: string }> = [
  { value: "due", label: "Due First (SM-2)" },
  { value: "fifo", label: "FIFO (Oldest Added)" },
  { value: "lifo", label: "LIFO (Newest Added)" },
  { value: "difficulty", label: "Difficulty (Hard → Easy)" },
  { value: "year", label: "Year (Newest → Oldest)" },
];

const RATING_BUTTONS: ReadonlyArray<{
  rating: ReviewRating;
  label: string;
  classes: string;
}> = [
  {
    rating: "again",
    label: "Again",
    classes:
      "border-red-600/40 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/20",
  },
  {
    rating: "hard",
    label: "Hard",
    classes:
      "border-amber-600/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20",
  },
  {
    rating: "good",
    label: "Good",
    classes:
      "border-emerald-600/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-500/20",
  },
  {
    rating: "easy",
    label: "Easy",
    classes:
      "border-sky-600/40 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20",
  },
];

export function DoubtQueueView({ exam, filters }: DoubtQueueViewProps) {
  const [studentId] = useState<string>(() => getOrCreateStudentId());

  const [dueOnly, setDueOnly] = useState<boolean>(true);
  const [sortBy, setSortBy] = useState<DoubtSortMode>("due");
  const [subject, setSubject] = useState<string>("");
  const [difficulty, setDifficulty] = useState<string>("");
  const [year, setYear] = useState<string>("");

  const [items, setItems] = useState<DoubtQueueItemResponse[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadQueue = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchDoubtQueue({
        student_id: studentId,
        exam,
        due_only: dueOnly,
        sort_by: sortBy,
        subject: subject || undefined,
        difficulty: difficulty || undefined,
        year: year ? Number(year) : undefined,
      });
      setItems(data);
    } catch (err) {
      setItems([]);
      setError(
        err instanceof Error ? err.message : "Failed to load doubt queue."
      );
    } finally {
      setLoading(false);
    }
  }, [studentId, exam, dueOnly, sortBy, subject, difficulty, year]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  const handleReview = async (itemId: string, rating: ReviewRating) => {
    setBusyId(itemId);
    setError(null);
    try {
      await reviewDoubtItem(itemId, { student_id: studentId, rating });
      await loadQueue();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to record review rating."
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (itemId: string) => {
    setBusyId(itemId);
    setError(null);
    try {
      await deleteDoubtItem(itemId, studentId);
      await loadQueue();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove doubt item."
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Symmetric Filter Bar */}
      <section className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-4 sm:p-5 space-y-4 rounded-none">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-neutral-200 dark:border-neutral-800 pb-3">
          <div className="flex items-center gap-2">
            <Brain className="w-4 h-4 text-neutral-500" />
            <h2 className="text-sm font-semibold tracking-tight">
              Spaced-Repetition Doubt Queue ({items.length})
            </h2>
          </div>

          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-mono cursor-pointer">
              <input
                type="checkbox"
                checked={dueOnly}
                onChange={(e) => setDueOnly(e.target.checked)}
              />
              Due Only
            </label>
            <button
              type="button"
              onClick={() => void loadQueue()}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono border border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Refresh
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="block space-y-1">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Sort Order
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as DoubtSortMode)}
              className="w-full px-3 py-2 text-xs font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none"
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Subject
            </span>
            <select
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none"
            >
              <option value="">All Subjects</option>
              {filters.subjects.map((subj) => (
                <option key={subj} value={subj}>
                  {subj}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Difficulty
            </span>
            <select
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none"
            >
              <option value="">All Difficulties</option>
              <option value="Easy">Easy</option>
              <option value="Medium">Medium</option>
              <option value="Hard">Hard</option>
            </select>
          </label>

          <label className="block space-y-1">
            <span className="block text-[11px] font-mono uppercase tracking-wider text-neutral-500">
              Year
            </span>
            <select
              value={year}
              onChange={(e) => setYear(e.target.value)}
              className="w-full px-3 py-2 text-xs font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none"
            >
              <option value="">All Years</option>
              {filters.years.map((yr) => (
                <option key={yr} value={String(yr)}>
                  {yr}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>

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
        <div className="space-y-4 animate-pulse">
          {[1, 2].map((idx) => (
            <div
              key={idx}
              className="h-44 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 text-center space-y-2">
          <p className="text-sm font-medium text-neutral-800 dark:text-neutral-200">
            {dueOnly
              ? "No doubts are due for review right now."
              : "Your doubt queue is empty."}
          </p>
          <p className="text-xs font-mono text-neutral-500">
            Save questions from Chapter-wise Practice or Mock Test Mode using
            &ldquo;Save to Doubt Queue&rdquo;.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {items.map((item) => {
            const q = item.question;
            const optionEntries = q?.options_json
              ? Object.entries(q.options_json).sort(([a], [b]) =>
                  a.localeCompare(b)
                )
              : [];
            const isBusy = busyId === item.id;

            return (
              <article
                key={item.id}
                className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-5 space-y-4 rounded-none"
              >
                {/* Header Metadata */}
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-neutral-100 dark:border-neutral-800">
                  <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
                    <span className="px-2 py-0.5 bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 font-semibold">
                      {item.subject ?? "General"}
                    </span>
                    {item.chapter && (
                      <span className="px-2 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                        {item.chapter}
                      </span>
                    )}
                    {item.year && (
                      <span className="px-2 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                        {item.year}
                      </span>
                    )}
                    {item.difficulty && (
                      <span className="px-2 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                        {item.difficulty}
                      </span>
                    )}
                    <span className="px-2 py-0.5 border border-neutral-200 dark:border-neutral-800 text-neutral-500">
                      {item.source}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px] font-mono text-neutral-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      Interval: {item.interval_days}d · Reps: {item.repetitions}{" "}
                      · EF: {item.ease_factor.toFixed(2)}
                    </span>
                    <span className="uppercase px-2 py-0.5 border border-neutral-300 dark:border-neutral-700">
                      {item.status}
                    </span>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleDelete(item.id)}
                      aria-label="Delete doubt item"
                      className="inline-flex items-center gap-1 px-2 py-1 border border-red-500/30 text-red-600 dark:text-red-400 hover:bg-red-500/10 disabled:opacity-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Delete
                    </button>
                  </div>
                </div>

                {/* Question Body */}
                {q ? (
                  <div className="space-y-3">
                    <div className="text-sm text-neutral-900 dark:text-neutral-100 leading-relaxed">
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
                    {optionEntries.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {optionEntries.map(([key, val]) => (
                          <div
                            key={key}
                            className="border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 px-3 py-2 text-xs flex items-start gap-2"
                          >
                            <span className="font-mono font-semibold text-neutral-500">
                              {key}.
                            </span>
                            <MathText text={val} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs font-mono text-neutral-500">
                    Question ID: {item.question_id}
                  </p>
                )}

                {item.note && (
                  <p className="text-xs font-mono border-l-2 border-neutral-400 pl-3 text-neutral-600 dark:text-neutral-400">
                    Note: {item.note}
                  </p>
                )}

                {/* SM-2 Review Actions */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-neutral-100 dark:border-neutral-800">
                  {RATING_BUTTONS.map((btn) => (
                    <button
                      key={btn.rating}
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleReview(item.id, btn.rating)}
                      className={`py-2 text-xs font-mono font-semibold uppercase tracking-wider border transition-colors disabled:opacity-50 cursor-pointer ${btn.classes}`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
