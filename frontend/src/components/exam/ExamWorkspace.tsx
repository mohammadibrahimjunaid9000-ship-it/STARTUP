"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Brain,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { CustomTestBuilder } from "@/components/exam/CustomTestBuilder";
import { DoubtQueueView } from "@/components/exam/DoubtQueueView";
import { MockTestMode } from "@/components/exam/MockTestMode";
import { PracticeMode } from "@/components/exam/PracticeMode";
import { fetchExamFilters } from "@/lib/api";
import { EXAM_CONFIGS } from "@/lib/examConfig";
import type {
  CustomTestDetailResponse,
  ExamCode,
  FilterMetadataResponse,
} from "@/types/exam";

type ActiveMode = "practice" | "mock" | "custom" | "doubt";

interface ExamWorkspaceProps {
  examCode: ExamCode;
}

export function ExamWorkspace({ examCode }: ExamWorkspaceProps) {
  const config = EXAM_CONFIGS[examCode];
  const [mode, setMode] = useState<ActiveMode>("practice");
  const [activeCustomTest, setActiveCustomTest] =
    useState<CustomTestDetailResponse | null>(null);
  const [filters, setFilters] = useState<FilterMetadataResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    fetchExamFilters(examCode)
      .then((data) => {
        if (!active) return;
        setFilters(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setFilters(null);
        setError(
          err instanceof Error
            ? err.message
            : `Failed to load ${config.label} filter metadata.`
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
  }, [examCode, config.label]);

  const totalQuestions = filters
    ? Object.values(filters.chapters_by_subject)
        .flat()
        .reduce((acc, ch) => acc + ch.count, 0)
    : null;

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Exam Header & Mode Tabs */}
      <header className="border-b border-neutral-200 dark:border-neutral-800 pb-6 flex flex-col md:flex-row md:items-end md:justify-between gap-5">
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-wider text-neutral-500 hover:text-neutral-900 dark:hover:text-neutral-100 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            All Examinations
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
              {config.label}
            </h1>
            <span className="text-xs font-mono px-2 py-0.5 border border-neutral-300 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
              {config.code}
            </span>
            <span className="text-xs font-mono px-2 py-0.5 border border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400">
              {config.markingDetail}
            </span>
            {totalQuestions !== null && (
              <span className="text-xs font-mono px-2 py-0.5 bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 tabular-nums">
                {totalQuestions.toLocaleString("en-IN")} Verified Qs
              </span>
            )}
          </div>
          <p className="text-sm text-neutral-600 dark:text-neutral-400">
            {config.fullName} · {config.durationMinutes} Mins
            {config.fullTestTarget ? ` · ${config.fullTestTarget} Qs Target` : ""}
          </p>
        </div>

        {/* Sharp 4-Tab Mode Switcher */}
        <div
          role="tablist"
          aria-label="Exam Mode"
          className="grid grid-cols-2 sm:grid-cols-4 border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 self-start md:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === "practice"}
            onClick={() => {
              setActiveCustomTest(null);
              setMode("practice");
            }}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider transition-colors cursor-pointer ${
              mode === "practice"
                ? "bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                : "text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            Practice
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "mock"}
            onClick={() => {
              setActiveCustomTest(null);
              setMode("mock");
            }}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider border-l border-neutral-300 dark:border-neutral-700 transition-colors cursor-pointer ${
              mode === "mock"
                ? "bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                : "text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            <Timer className="w-3.5 h-3.5" />
            Shift Mock
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "custom"}
            onClick={() => setMode("custom")}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider border-t sm:border-t-0 sm:border-l border-neutral-300 dark:border-neutral-700 transition-colors cursor-pointer ${
              mode === "custom"
                ? "bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                : "text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Custom Mock
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === "doubt"}
            onClick={() => {
              setActiveCustomTest(null);
              setMode("doubt");
            }}
            className={`inline-flex items-center justify-center gap-2 px-3.5 py-2.5 text-xs font-mono uppercase tracking-wider border-t sm:border-t-0 border-l border-neutral-300 dark:border-neutral-700 transition-colors cursor-pointer ${
              mode === "doubt"
                ? "bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                : "text-neutral-700 dark:text-neutral-300 hover:bg-neutral-100 dark:hover:bg-neutral-800"
            }`}
          >
            <Brain className="w-3.5 h-3.5" />
            Doubt Queue
          </button>
        </div>
      </header>

      {/* Body */}
      {loading ? (
        <div className="border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-neutral-900 p-8 space-y-4 animate-pulse">
          <div className="h-6 w-56 bg-neutral-200 dark:bg-neutral-800" />
          <div className="h-40 w-full bg-neutral-200 dark:bg-neutral-800" />
        </div>
      ) : error ? (
        <div
          role="alert"
          className="border border-red-500/40 bg-red-500/5 p-6 flex items-start gap-3.5"
        >
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-sm">
            <p className="font-semibold text-red-700 dark:text-red-300">
              Unable to Load {config.label} Metadata
            </p>
            <p className="text-xs font-mono text-red-700/90 dark:text-red-300/90">
              {error}
            </p>
          </div>
        </div>
      ) : filters ? (
        mode === "practice" ? (
          <PracticeMode
            exam={config.code}
            markingDetail={config.markingDetail}
            filters={filters}
          />
        ) : mode === "mock" ? (
          <MockTestMode
            exam={config.code}
            examLabel={config.label}
            markingDetail={config.markingDetail}
            filters={filters}
            durationMinutes={config.durationMinutes}
            fullTestTarget={config.fullTestTarget}
          />
        ) : mode === "custom" ? (
          activeCustomTest ? (
            <MockTestMode
              key={activeCustomTest.id ?? activeCustomTest.title}
              exam={activeCustomTest.exam}
              examLabel={activeCustomTest.title}
              markingDetail={
                EXAM_CONFIGS[activeCustomTest.exam]?.markingDetail ??
                config.markingDetail
              }
              filters={filters}
              durationMinutes={activeCustomTest.duration_minutes}
              initialCustomTest={activeCustomTest}
              onExitCustomTest={() => setActiveCustomTest(null)}
            />
          ) : (
            <CustomTestBuilder
              exam={config.code}
              filters={filters}
              onLaunchCustomTest={(test) => setActiveCustomTest(test)}
            />
          )
        ) : (
          <DoubtQueueView exam={config.code} filters={filters} />
        )
      ) : null}
    </main>
  );
}
