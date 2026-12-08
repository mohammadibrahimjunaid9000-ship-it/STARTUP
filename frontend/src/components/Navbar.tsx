"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Activity, Layers } from "lucide-react";
import { fetchHealthStatus } from "@/lib/api";
import { EXAM_LIST } from "@/lib/examConfig";

export function Navbar() {
  const pathname = usePathname();
  const [status, setStatus] = useState<"checking" | "online" | "offline">(
    "checking"
  );

  useEffect(() => {
    let active = true;

    fetchHealthStatus()
      .then((res) => {
        if (!active) return;
        setStatus(
          res.status === "ok" && res.database === "connected"
            ? "online"
            : "offline"
        );
      })
      .catch(() => {
        if (!active) return;
        setStatus("offline");
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-neutral-200 dark:border-neutral-800 bg-white/95 dark:bg-neutral-950/95 backdrop-blur-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
        {/* Brand */}
        <Link
          href="/"
          className="flex items-center gap-2.5 text-neutral-900 dark:text-neutral-50 hover:opacity-80 transition-opacity shrink-0"
        >
          <span className="w-7 h-7 border border-neutral-900 dark:border-neutral-100 flex items-center justify-center bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950">
            <Layers className="w-3.5 h-3.5" />
          </span>
          <span className="font-semibold tracking-tight text-sm sm:text-base">
            PYQ &amp; Mock Engine
          </span>
        </Link>

        {/* Exam Switcher */}
        <nav
          aria-label="Exam Switcher"
          className="hidden md:flex items-center border border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-neutral-900"
        >
          {EXAM_LIST.map((item) => {
            const isActive = pathname.startsWith(item.href);

            return (
              <Link
                key={item.code}
                href={item.href}
                className={`px-3 py-1.5 text-xs font-mono transition-colors border-l first:border-l-0 border-neutral-200 dark:border-neutral-800 ${
                  isActive
                    ? "bg-neutral-900 text-neutral-50 dark:bg-neutral-100 dark:text-neutral-950 font-semibold"
                    : "text-neutral-700 dark:text-neutral-300 hover:bg-neutral-200/60 dark:hover:bg-neutral-800"
                }`}
              >
                {item.navLabel}
              </Link>
            );
          })}
        </nav>

        {/* Live Backend Status Pill */}
        <div
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-mono uppercase tracking-wider border rounded-none shrink-0 ${
            status === "checking"
              ? "border-neutral-300 dark:border-neutral-700 bg-neutral-100 dark:bg-neutral-900 text-neutral-600 dark:text-neutral-400"
              : status === "online"
                ? "border-emerald-600/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400"
                : "border-red-600/30 bg-red-500/10 text-red-700 dark:text-red-400"
          }`}
        >
          <Activity className="w-3 h-3" />
          <span>
            {status === "checking"
              ? "Checking"
              : status === "online"
                ? "API Online"
                : "API Offline"}
          </span>
        </div>
      </div>
    </header>
  );
}
