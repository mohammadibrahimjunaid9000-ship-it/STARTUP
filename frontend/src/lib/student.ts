const STUDENT_ID_KEY = "pyq_engine_student_id";

/**
 * Return a persistent browser-local student identifier without requiring RBAC.
 */
export function getOrCreateStudentId(): string {
  if (typeof window === "undefined") {
    return "student-ssr";
  }

  try {
    const existing = window.localStorage.getItem(STUDENT_ID_KEY);
    if (existing && existing.trim()) {
      return existing.trim();
    }

    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? `stu_${crypto.randomUUID()}`
        : `stu_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;

    window.localStorage.setItem(STUDENT_ID_KEY, generated);
    return generated;
  } catch {
    return "student-local";
  }
}
