"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Database,
  RefreshCw,
  Server,
  XCircle,
} from "lucide-react";
import { fetchHealthStatus, HealthStatus } from "@/lib/api";
import { EXAM_LIST } from "@/lib/examConfig";

export default function ExamHubPage() {
  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const loadHealth = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchHealthStatus();
      setHealth(data);
    } catch (err) {
      setHealth(null);
      setError(
        err instanceof Error
          ? err.message
          : "Failed to connect to the backend health endpoint."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;

    fetchHealthStatus()
      .then((data) => {
        if (!active) return;
        setHealth(data);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setHealth(null);
        setError(
          err instanceof Error
            ? err.message
            : "Failed to connect to the backend health endpoint."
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
  }, []);

  const isConnected = health?.status === "ok" && health?.database === "connected";

  return (
    <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col justify-between gap-10">
      <div className="space-y-8">
        {/* Hero Header */}
        <header className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pb-6 border-b border-neutral-200 dark:border-neutral-800">
          <div className="space-y-1.5">
            <p className="text-xs font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              Exam Hub · Verified Question Bank
            </p>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-neutral-900 dark:text-neutral-50">
              Select Your Examination
            </h1>
            <p className="text-sm text-neutral-600 dark:text-neutral-400">
              Chapter-wise PYQ practice with instant verification &amp; full
              shift-wise timed mock tests.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadHealth()}
            disabled={loading}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-mono uppercase tracking-wider border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-neutral-800 dark:text-neutral-200 hover:bg-neutral-100 dark:hover:bg-neutral-800 disabled:opacity-50 transition-colors rounded-none cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Sync Live Counts
          </button>
        </header>

        {/* Explicit Error Banner */}
        {error && !loading && (
          <section
            role="alert"
            className="border border-red-500/40 bg-red-500/5 p-5 rounded-none flex items-start gap-3.5"
          >
            <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1 text-sm">
              <p className="font-semibold text-red-700 dark:text-red-300">
                Backend or Database Connection Unavailable
              </p>
              <p className="text-red-700/90 dark:text-red-300/90 font-mono text-xs break-words">
                {error}
              </p>
            </div>
          </section>
        )}

        {/* Symmetric 3-Column Infrastructure Strip */}
        <section
          aria-label="Infrastructure Status"
          className="grid grid-cols-1 md:grid-cols-3 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-none"
        >
          <div className="bg-white dark:bg-neutral-900 p-5 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                FastAPI Engine
              </span>
              {loading ? (
                <div className="h-6 w-28 bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
              ) : (
                <div className="flex items-center gap-2">
                  {isConnected ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                  )}
                  <span className="text-sm font-semibold">
                    {isConnected ? "Connected" : "Unreachable"}
                  </span>
                </div>
              )}
            </div>
            <Server className="w-4 h-4 text-neutral-400" />
          </div>

          <div className="bg-white dark:bg-neutral-900 p-5 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Supabase PostgreSQL
              </span>
              {loading ? (
                <div className="h-6 w-28 bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
              ) : (
                <div className="flex items-center gap-2">
                  {isConnected ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                  )}
                  <span className="text-sm font-semibold capitalize">
                    {health?.database ?? "Disconnected"}
                  </span>
                </div>
              )}
            </div>
            <Database className="w-4 h-4 text-neutral-400" />
          </div>

          <div className="bg-white dark:bg-neutral-900 p-5 flex items-center justify-between">
            <div className="space-y-1">
              <span className="text-[11px] font-mono uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                Verified Question Bank
              </span>
              {loading ? (
                <div className="h-6 w-24 bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
              ) : (
                <p className="text-lg font-semibold font-mono tabular-nums">
                  {health ? health.total_questions.toLocaleString("en-IN") : "—"}
                </p>
              )}
            </div>
            <span className="text-[11px] font-mono text-neutral-400">
              public.questions
            </span>
          </div>
        </section>

        {/* Symmetric 5-Column Exam Launch Grid */}
        <section aria-label="Supported Examinations" className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-mono uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              Examinations
            </h2>
            <span className="text-xs font-mono text-neutral-500 dark:text-neutral-400">
              Live Counts from Supabase
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-px bg-neutral-200 dark:bg-neutral-800 border border-neutral-200 dark:border-neutral-800 rounded-none">
            {EXAM_LIST.map((exam) => {
              const count = health?.exam_counts?.[exam.code];

              return (
                <article
                  key={exam.code}
                  className="p-5 flex flex-col justify-between gap-6 transition-colors bg-white dark:bg-neutral-900 hover:bg-neutral-50 dark:hover:bg-neutral-800/80"
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-block text-[10px] font-mono uppercase tracking-widest px-1.5 py-0.5 border border-neutral-200 dark:border-neutral-700 text-neutral-600 dark:text-neutral-400">
                        {exam.code}
                      </span>
                      <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-600/30">
                        Active
                      </span>
                    </div>
                    <h3 className="text-base font-semibold tracking-tight text-neutral-900 dark:text-neutral-100">
                      {exam.label}
                    </h3>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {exam.category}
                    </p>
                    <p className="text-[11px] font-mono text-neutral-500 dark:text-neutral-400">
                      {exam.markingShort}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-neutral-200/80 dark:border-neutral-800">
                    {loading ? (
                      <div className="h-7 w-20 bg-neutral-200 dark:bg-neutral-800 animate-pulse" />
                    ) : (
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-xl font-semibold font-mono tabular-nums text-neutral-900 dark:text-neutral-50">
                          {typeof count === "number"
                            ? count.toLocaleString("en-IN")
                            : "—"}
                        </span>
                        <span className="text-[11px] font-mono text-neutral-400">
                          Qs
                        </span>
                      </div>
                    )}

                    <Link
                      href={exam.href}
                      className="w-full inline-flex items-center justify-between px-3 py-2 text-xs font-mono uppercase tracking-wider bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 hover:opacity-90 transition-opacity rounded-none"
                    >
                      <span>Launch</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      </div>

      {/* Footer */}
      <footer className="pt-6 border-t border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs font-mono text-neutral-500 dark:text-neutral-400">
        <span>PYQ &amp; Mock Engine · Server-Side Graded</span>
        <span>Live Supabase Data · Zero Mock Data</span>
      </footer>
    </main>
  );
}
