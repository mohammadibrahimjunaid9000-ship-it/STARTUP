import type { ExamCode } from "@/types/exam";

export interface ExamConfig {
  code: ExamCode;
  slug: string;
  href: string;
  label: string;
  navLabel: string;
  fullName: string;
  category: string;
  positiveMarks: number;
  negativeMarks: number;
  markingShort: string;
  markingDetail: string;
  durationMinutes: number;
  fullTestTarget: number | null;
}

export const EXAM_CONFIGS: Record<ExamCode, ExamConfig> = {
  TG_EAMCET: {
    code: "TG_EAMCET",
    slug: "tg-eamcet",
    href: "/exams/tg-eamcet",
    label: "TG EAPCET",
    navLabel: "TG EAPCET",
    fullName:
      "Telangana Engineering, Agriculture & Pharmacy Common Entrance Test",
    category: "Engineering & Agri",
    positiveMarks: 1,
    negativeMarks: 0,
    markingShort: "+1 / 0 · 180m",
    markingDetail: "+1 Correct / 0 Negative",
    durationMinutes: 180,
    fullTestTarget: 160,
  },
  AP_EAMCET: {
    code: "AP_EAMCET",
    slug: "ap-eamcet",
    href: "/exams/ap-eamcet",
    label: "AP EAPCET",
    navLabel: "AP EAPCET",
    fullName:
      "Andhra Pradesh Engineering, Agriculture & Pharmacy Common Entrance Test",
    category: "Engineering & Agri",
    positiveMarks: 1,
    negativeMarks: 0,
    markingShort: "+1 / 0 · 180m",
    markingDetail: "+1 Correct / 0 Negative",
    durationMinutes: 180,
    fullTestTarget: 160,
  },
  JEE_MAIN: {
    code: "JEE_MAIN",
    slug: "jee-main",
    href: "/exams/jee-main",
    label: "JEE Main",
    navLabel: "JEE Main",
    fullName: "Joint Entrance Examination (Main) — NTA",
    category: "National Engineering",
    positiveMarks: 4,
    negativeMarks: -1,
    markingShort: "+4 / -1 · 180m",
    markingDetail: "+4 Correct / -1 Incorrect",
    durationMinutes: 180,
    fullTestTarget: 90,
  },
  NEET: {
    code: "NEET",
    slug: "neet",
    href: "/exams/neet",
    label: "NEET UG",
    navLabel: "NEET",
    fullName: "National Eligibility cum Entrance Test (UG)",
    category: "National Medical",
    positiveMarks: 4,
    negativeMarks: -1,
    markingShort: "+4 / -1 · 200m",
    markingDetail: "+4 Correct / -1 Incorrect",
    durationMinutes: 200,
    fullTestTarget: 200,
  },
  JEE_ADVANCED: {
    code: "JEE_ADVANCED",
    slug: "jee-advanced",
    href: "/exams/jee-advanced",
    label: "JEE Advanced",
    navLabel: "JEE Advanced",
    fullName: "Joint Entrance Examination (Advanced) — IIT",
    category: "IIT Entrance",
    positiveMarks: 4,
    negativeMarks: -1,
    markingShort: "+4 / -1 · 180m",
    markingDetail: "+4 Correct / -1 Incorrect",
    durationMinutes: 180,
    fullTestTarget: null,
  },
};

export const EXAM_LIST: ReadonlyArray<ExamConfig> = [
  EXAM_CONFIGS.TG_EAMCET,
  EXAM_CONFIGS.AP_EAMCET,
  EXAM_CONFIGS.JEE_MAIN,
  EXAM_CONFIGS.NEET,
  EXAM_CONFIGS.JEE_ADVANCED,
];
