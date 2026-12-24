"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Clock,
  Layers,
  Play,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import {
  assembleCustomTest,
  fetchCustomTestDetail,
  fetchCustomTests,
} from "@/lib/api";
import { EXAM_LIST } from "@/lib/examConfig";
import { getOrCreateStudentId } from "@/lib/student";
import type {
  AttemptFilter,
  CustomTestDetailResponse,
  CustomTestSummary,
  ExamCode,
  FilterMetadataResponse,
} from "@/types/exam";

interface CustomTestBuilderProps {
  exam: ExamCode;
  filters: FilterMetadataResponse;
  onLaunchCustomTest: (test: CustomTestDetailResponse) => void;
}

const DIFFICULTY_OPTIONS = ["Easy", "Medium", "Hard"] as const;
const ATTEMPT_FILTERS: ReadonlyArray<{ value: AttemptFilter; label: string }> = [
  { value: "all", label: "All Questions" },
  { value: "unattempted", label: "Unattempted Only" },
  { value: "attempted", label: "Attempted Only" },
  { value: "incorrect_only", label: "Incorrect Only" },
];

export function CustomTestBuilder({
  exam,
  filters,
  onLaunchCustomTest,
}: CustomTestBuilderProps) {
  const [studentId] = useState<string>(() => getOrCreateStudentId());

  const [selectedExam, setSelectedExam] = useState<ExamCode>(exam);
  const [title, setTitle] = useState<string>(() => `${exam} Custom Mock`);
  const [selectedSubjects, setSelectedSubjects] = useState<string[]>([]);
  const [selectedChapters, setSelectedChapters] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<number[]>([]);
  const [selectedDifficulties, setSelectedDifficulties] = useState<string[]>([]);
  const [attemptFilter, setAttemptFilter] = useState<AttemptFilter>("all");
  const [questionCount, setQuestionCount] = useState<number>(25);

  const [autoTiming, setAutoTiming] = useState<boolean>(true);
  const [manualDuration, setManualDuration] = useState<number>(30);
  const [lastRecommendedMinutes, setLastRecommendedMinutes] = useState<
    number | null
  >(null);

  const [assembling, setAssembling] = useState<boolean>(false);
  const [assembleError, setAssembleError] = useState<string | null>(null);

  const [savedTests, setSavedTests] = useState<CustomTestSummary[]>([]);
  const [loadingSaved, setLoadingSaved] = useState<boolean>(true);
  const [savedError, setSavedError] = useState<string | null>(null);
  const [launchingId, setLaunchingId] = useState<string | null>(null);

  const availableChapters = useMemo(() => {
    const activeSubjects =
      selectedSubjects.length > 0 ? selectedSubjects : filters.subjects;
    const seen = new Set<string>();
    const list: string[] = [];
    for (const subj of activeSubjects) {
      for (const ch of filters.chapters_by_subject[subj] ?? []) {
        if (!seen.has(ch.chapter)) {
          seen.add(ch.chapter);
          list.push(ch.chapter);
        }
      }
    }
    return list;
  }, [filters, selectedSubjects]);

  const loadSavedTests = useCallback(async () => {
    setLoadingSaved(true);
    setSavedError(null);
    try {
      const list = await fetchCustomTests(studentId);
      setSavedTests(list);
    } catch (err) {
      setSavedTests([]);
      setSavedError(
        err instanceof Error ? err.message : "Failed to load saved custom tests."
      );
    } finally {
      setLoadingSaved(false);
    }
  }, [studentId]);

  useEffect(() => {
    void loadSavedTests();
  }, [loadSavedTests]);

  const toggleString = (
    value: string,
    current: string[],
    setter: (next: string[]) => void
  ) => {
    if (current.includes(value)) {
      setter(current.filter((item) => item !== value));
    } else {
      setter([...current, value]);
    }
  };

  const toggleYear = (year: number) => {
    if (selectedYears.includes(year)) {
      setSelectedYears(selectedYears.filter((y) => y !== year));
    } else {
      setSelectedYears([...selectedYears, year]);
    }
  };

  const handleAssembleAndLaunch = async () => {
    setAssembling(true);
    setAssembleError(null);
    try {
      const assembled = await assembleCustomTest({
        student_id: studentId,
        title: title.trim() || `${selectedExam} Custom Mock`,
        exam: selectedExam,
        subjects: selectedSubjects,
        chapters: selectedChapters,
        years: selectedYears,
        difficulties: selectedDifficulties,
        attempt_filter: attemptFilter,
        question_count: Math.min(160, Math.max(1, questionCount)),
        duration_minutes: autoTiming ? null : Math.max(1, manualDuration),
      });

      const recMins =
        assembled.config_json?.recommended_duration_minutes ??
        assembled.duration_minutes;
      setLastRecommendedMinutes(recMins);

      if (assembled.persisted) {
        void loadSavedTests();
      }
      onLaunchCustomTest(assembled);
    } catch (err) {
      setAssembleError(
        err instanceof Error ? err.message : "Failed to assemble custom test."
      );
    } finally {
      setAssembling(false);
    }
  };

  const handleOpenSavedTest = async (testId: string) => {
    setLaunchingId(testId);
    setSavedError(null);
    try {
      const detail = await fetchCustomTestDetail(testId);
      onLaunchCustomTest(detail);
    } catch (err) {
      setSavedError(
        err instanceof Error ? err.message : "Failed to load saved custom test."
      );
    } finally {
      setLaunchingId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left 7 Cols: Custom Test Builder */}
      <section className="lg:col-span-7 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-6 rounded-none">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              Custom Mock Builder
            </p>
            <h2 className="text-lg font-semibold tracking-tight">
              Assemble Segregated Mock Test
            </h2>
          </div>
          <SlidersHorizontal className="w-5 h-5 text-neutral-400 shrink-0" />
        </div>

        {/* Title & Exam */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="block text-xs font-mono uppercase tracking-wider text-neutral-500">
              Test Title
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Physics + Chem 2024 Hard"
              className="w-full px-3 py-2 text-sm border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100 rounded-none"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-mono uppercase tracking-wider text-neutral-500">
              Exam
            </span>
            <select
              value={selectedExam}
              onChange={(e) => setSelectedExam(e.target.value as ExamCode)}
              className="w-full px-3 py-2 text-sm font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 focus:outline-none focus:border-neutral-900 dark:focus:border-neutral-100 rounded-none"
            >
              {EXAM_LIST.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.label} ({item.code})
                </option>
              ))}
            </select>
          </label>
        </div>

        {/* Subjects (1, 2, or All) */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
              Subjects (select 1, 2, or leave empty for All)
            </span>
            {selectedSubjects.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedSubjects([]);
                  setSelectedChapters([]);
                }}
                className="text-[11px] font-mono underline text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
              >
                All Subjects
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {filters.subjects.map((subj) => {
              const active = selectedSubjects.includes(subj);
              return (
                <button
                  key={subj}
                  type="button"
                  onClick={() =>
                    toggleString(subj, selectedSubjects, setSelectedSubjects)
                  }
                  className={`px-3 py-1.5 text-xs font-mono border transition-colors cursor-pointer ${
                    active
                      ? "border-neutral-900 bg-neutral-900 text-neutral-50 dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                      : "border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                  }`}
                >
                  {subj}
                </button>
              );
            })}
          </div>
        </div>

        {/* Chapters (Optional) */}
        {availableChapters.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Chapters ({selectedChapters.length || "All"})
              </span>
              {selectedChapters.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedChapters([])}
                  className="text-[11px] font-mono underline text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 cursor-pointer"
                >
                  Clear Chapters
                </button>
              )}
            </div>
            <div className="max-h-32 overflow-y-auto border border-neutral-200 dark:border-neutral-800 p-2 flex flex-wrap gap-1.5 bg-neutral-50 dark:bg-neutral-950">
              {availableChapters.map((chap) => {
                const active = selectedChapters.includes(chap);
                return (
                  <button
                    key={chap}
                    type="button"
                    onClick={() =>
                      toggleString(chap, selectedChapters, setSelectedChapters)
                    }
                    className={`px-2 py-1 text-[11px] font-mono border transition-colors cursor-pointer ${
                      active
                        ? "border-neutral-900 bg-neutral-900 text-neutral-50 dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950"
                        : "border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {chap}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Years & Difficulties (Symmetric 2-Column) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Years ({selectedYears.length || "All"})
              </span>
              {selectedYears.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedYears([])}
                  className="text-[11px] font-mono underline text-neutral-500 cursor-pointer"
                >
                  All
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {filters.years.map((yr) => {
                const active = selectedYears.includes(yr);
                return (
                  <button
                    key={yr}
                    type="button"
                    onClick={() => toggleYear(yr)}
                    className={`px-2.5 py-1 text-xs font-mono border transition-colors cursor-pointer ${
                      active
                        ? "border-neutral-900 bg-neutral-900 text-neutral-50 dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                        : "border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Difficulty ({selectedDifficulties.length || "All"})
              </span>
              {selectedDifficulties.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSelectedDifficulties([])}
                  className="text-[11px] font-mono underline text-neutral-500 cursor-pointer"
                >
                  All
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTY_OPTIONS.map((diff) => {
                const active = selectedDifficulties.includes(diff);
                return (
                  <button
                    key={diff}
                    type="button"
                    onClick={() =>
                      toggleString(
                        diff,
                        selectedDifficulties,
                        setSelectedDifficulties
                      )
                    }
                    className={`py-1.5 text-xs font-mono border transition-colors cursor-pointer ${
                      active
                        ? "border-neutral-900 bg-neutral-900 text-neutral-50 dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                        : "border-neutral-300 dark:border-neutral-700 hover:bg-neutral-100 dark:hover:bg-neutral-800"
                    }`}
                  >
                    {diff}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Attempt Filter & Question Count & Timing */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-neutral-200 dark:border-neutral-800">
          <label className="block space-y-1.5">
            <span className="block text-xs font-mono uppercase tracking-wider text-neutral-500">
              Attempt Filter
            </span>
            <select
              value={attemptFilter}
              onChange={(e) =>
                setAttemptFilter(e.target.value as AttemptFilter)
              }
              className="w-full px-3 py-2 text-xs font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none"
            >
              {ATTEMPT_FILTERS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="block text-xs font-mono uppercase tracking-wider text-neutral-500">
              Question Count (1–160)
            </span>
            <input
              type="number"
              min={1}
              max={160}
              value={questionCount}
              onChange={(e) =>
                setQuestionCount(
                  Math.min(160, Math.max(1, Number(e.target.value) || 1))
                )
              }
              className="w-full px-3 py-2 text-sm font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none"
            />
          </label>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono uppercase tracking-wider text-neutral-500">
                Timing
              </span>
              <label className="inline-flex items-center gap-1.5 text-[11px] font-mono cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoTiming}
                  onChange={(e) => setAutoTiming(e.target.checked)}
                />
                Auto
              </label>
            </div>
            {autoTiming ? (
              <div className="px-3 py-2 text-xs font-mono border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-950 text-neutral-600 dark:text-neutral-400 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lastRecommendedMinutes !== null
                    ? `Recommended: ${lastRecommendedMinutes}m`
                    : "Exam-proportional"}
                </span>
              </div>
            ) : (
              <input
                type="number"
                min={1}
                value={manualDuration}
                onChange={(e) =>
                  setManualDuration(Math.max(1, Number(e.target.value) || 1))
                }
                placeholder="Minutes"
                className="w-full px-3 py-2 text-sm font-mono border border-neutral-300 dark:border-neutral-700 bg-neutral-50 dark:bg-neutral-950 rounded-none"
              />
            )}
          </div>
        </div>

        {assembleError && (
          <div
            role="alert"
            className="border border-red-500/40 bg-red-500/5 p-3 flex items-center gap-2.5 text-xs font-mono text-red-700 dark:text-red-300"
          >
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{assembleError}</span>
          </div>
        )}

        <button
          type="button"
          disabled={assembling}
          onClick={handleAssembleAndLaunch}
          className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-mono font-semibold bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 transition-opacity disabled:opacity-50 cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          {assembling
            ? "Assembling Custom Test..."
            : "Assemble & Launch Mock Test"}
        </button>
      </section>

      {/* Right 5 Cols: Saved Custom Tests */}
      <section className="lg:col-span-5 border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-6 space-y-4 rounded-none">
        <div className="flex items-center justify-between border-b border-neutral-200 dark:border-neutral-800 pb-4">
          <div className="space-y-1">
            <p className="text-xs font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              Saved Tests
            </p>
            <h3 className="text-lg font-semibold tracking-tight">
              Your Custom Mocks
            </h3>
          </div>
          <Layers className="w-5 h-5 text-neutral-400 shrink-0" />
        </div>

        {savedError && (
          <div
            role="alert"
            className="border border-red-500/40 bg-red-500/5 p-3 text-xs font-mono text-red-700 dark:text-red-300"
          >
            {savedError}
          </div>
        )}

        {loadingSaved ? (
          <div className="space-y-2.5 animate-pulse">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-16 bg-neutral-100 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800"
              />
            ))}
          </div>
        ) : savedTests.length === 0 ? (
          <div className="border border-dashed border-neutral-300 dark:border-neutral-700 p-6 text-center text-xs font-mono text-neutral-500">
            No saved custom tests yet. Assemble your first segregated mock test
            on the left.
          </div>
        ) : (
          <div className="space-y-2.5 max-h-[540px] overflow-y-auto">
            {savedTests.map((t) => {
              const recMins =
                t.config_json?.recommended_duration_minutes ?? t.duration_minutes;
              return (
                <div
                  key={t.id}
                  className="border border-neutral-200 dark:border-neutral-800 p-3.5 bg-neutral-50 dark:bg-neutral-950 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold truncate">{t.title}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-neutral-500">
                      <span>{t.exam}</span>
                      <span>·</span>
                      <span>{t.question_ids.length} Qs</span>
                      <span>·</span>
                      <span>{t.duration_minutes}m (rec {recMins}m)</span>
                      {t.config_json?.attempt_filter && (
                        <>
                          <span>·</span>
                          <span>{t.config_json.attempt_filter}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={launchingId === t.id}
                    onClick={() => void handleOpenSavedTest(t.id)}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-mono font-semibold bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 disabled:opacity-50 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {launchingId === t.id ? "Loading..." : "Launch"}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
