import type { AttendanceRecord } from "./attendance";
import type { CgpaRow, CourseRecord } from "./grades";

/**
 * Fictional demo data only. No real student, grade, or IUB record is used.
 * Stored locally in the browser; nothing is sent anywhere.
 */
const DEMO_COURSES: CourseRecord[] = [
  {
    id: "demo-1",
    code: "CSE 101",
    title: "Programming Language I",
    credits: 3,
    grade: "W",
    group: "Foundation Courses",
    semester: "Spring 2025",
  },
  {
    id: "demo-2",
    code: "CSE 101",
    title: "Programming Language I",
    credits: 3,
    grade: "A-",
    group: "Foundation Courses",
    semester: "Autumn 2025",
  },
  {
    id: "demo-3",
    code: "MAT 101",
    title: "Calculus & Analytical Geometry I",
    credits: 3,
    grade: "B+",
    group: "Foundation Courses",
    semester: "Autumn 2025",
  },
  {
    id: "demo-4",
    code: "ENG 101",
    title: "English Reading & Writing",
    credits: 3,
    grade: "A-",
    group: "Foundation Courses",
    semester: "Autumn 2025",
  },
  {
    id: "demo-5",
    code: "PHY 101",
    title: "Physics I",
    credits: 3,
    grade: "B+",
    group: "Foundation Courses",
    semester: "Autumn 2025",
  },
  {
    id: "demo-6",
    code: "CSE 102",
    title: "Programming Language II",
    credits: 3,
    grade: "B+",
    group: "Foundation Courses",
    semester: "Spring 2026",
  },
  {
    id: "demo-7",
    code: "CSE 201",
    title: "Data Structures",
    credits: 3,
    grade: "B",
    group: "Core Courses",
    semester: "Spring 2026",
  },
  {
    id: "demo-8",
    code: "MAT 201",
    title: "Discrete Mathematics",
    credits: 3,
    grade: "A-",
    group: "Core Courses",
    semester: "Spring 2026",
  },
  {
    id: "demo-9",
    code: "CSE 210",
    title: "Electronics I",
    credits: 3,
    grade: "C+",
    group: "Core Courses",
    semester: "Summer 2026",
  },
  {
    id: "demo-10",
    code: "CSE 216",
    title: "Microprocessor & Assembly Language",
    credits: 3,
    grade: "F",
    group: "Core Courses",
    semester: "Summer 2026",
  },
];

const DEMO_ATTENDANCE: AttendanceRecord[] = [
  {
    id: "att-1",
    code: "CSE 201",
    title: "Data Structures",
    held: 12,
    attended: 10,
    plannedTotal: 30,
  },
  {
    id: "att-2",
    code: "CSE 210",
    title: "Electronics I",
    held: 14,
    attended: 7,
    plannedTotal: 30,
  },
  {
    id: "att-3",
    code: "CSE 216",
    title: "Microprocessor & Assembly Language",
    held: 10,
    attended: 6,
    plannedTotal: 30,
  },
  {
    id: "att-4",
    code: "MAT 201",
    title: "Discrete Mathematics",
    held: 9,
    attended: 8,
    plannedTotal: 30,
  },
];

const DEMO_CALC_ROWS: CgpaRow[] = [
  {
    id: "calc-1",
    label: "Course 1",
    credits: 3,
    grade: "A",
    oldGrade: "",
  },
  {
    id: "calc-2",
    label: "Course 2",
    credits: 3,
    grade: "B",
    oldGrade: "",
  },
];

export const DEFAULT_COURSES: CourseRecord[] =
  process.env.NODE_ENV === "production" ? [] : DEMO_COURSES;
export const DEFAULT_ATTENDANCE: AttendanceRecord[] =
  process.env.NODE_ENV === "production" ? [] : DEMO_ATTENDANCE;
export const DEFAULT_CALC_ROWS: CgpaRow[] =
  process.env.NODE_ENV === "production" ? [] : DEMO_CALC_ROWS;
