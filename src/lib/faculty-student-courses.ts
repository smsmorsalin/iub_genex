import type { IrasBridgeBundle } from "./iras";

export function normalizeFacultyCourseCode(code: string): string {
  return code.replace(/[\s-]+/g, "").toUpperCase();
}

export function normalizeFacultyCourseTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export type StudentFacultyContext = {
  hasSnapshotCourses: boolean;
  myCourseKeys: Set<string>;
  myCourseTitleKeys: Set<string>;
};

/**
 * Collect the student's courses from every group in their saved IRAS snapshot
 * (foundation, core, major, minor, elective, other). No department is guessed
 * or hardcoded: shared foundation/core courses match any student whose
 * snapshot includes that course, by normalized course code or title.
 */
export function deriveStudentFacultyContext(
  bundle: IrasBridgeBundle | null,
): StudentFacultyContext {
  const myCourseKeys = new Set<string>();
  const myCourseTitleKeys = new Set<string>();
  if (!bundle) {
    return {
      hasSnapshotCourses: false,
      myCourseKeys,
      myCourseTitleKeys,
    };
  }

  function addCourse(courseId: string | undefined, courseName?: string) {
    const code = normalizeFacultyCourseCode(courseId ?? "");
    if (code) myCourseKeys.add(code);
    const title = normalizeFacultyCourseTitle(courseName ?? "");
    if (title) myCourseTitleKeys.add(title);
  }

  for (const row of bundle.catalogCourses) {
    addCourse(row.courseId, row.courseName);
  }
  for (const section of bundle.offeredSections) {
    addCourse(section.courseId, section.courseName);
  }
  for (const row of bundle.registeredCourses) {
    addCourse(row.courseId, row.courseName);
  }

  return {
    hasSnapshotCourses:
      myCourseKeys.size > 0 || myCourseTitleKeys.size > 0,
    myCourseKeys,
    myCourseTitleKeys,
  };
}
