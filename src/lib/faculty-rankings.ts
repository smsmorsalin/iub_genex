export type FacultyRankingRow = {
  faculty_id: string;
  full_name: string;
  designation: string | null;
  department_name: string | null;
  course_id: string | null;
  course_code: string | null;
  course_title: string | null;
  vote_count: number;
};

export type FacultyRankingGroup = {
  key: string;
  courseCode: string;
  courseTitle: string;
  rows: FacultyRankingRow[];
};

function compareText(left: string, right: string): number {
  return left.localeCompare(right, "en", { sensitivity: "base" });
}

/**
 * Group ranking rows by course. Courses with the highest vote count come
 * first, and faculty inside each course are ordered by votes descending.
 */
export function groupFacultyRankings(
  rows: FacultyRankingRow[],
): FacultyRankingGroup[] {
  const groups = new Map<string, FacultyRankingGroup>();

  for (const row of rows) {
    const key = row.course_id ?? "unlinked";
    const group =
      groups.get(key) ??
      ({
        key,
        courseCode: row.course_code ?? "Other faculty",
        courseTitle: row.course_title ?? "Not linked to a course yet",
        rows: [],
      } satisfies FacultyRankingGroup);
    group.rows.push(row);
    groups.set(key, group);
  }

  const result = [...groups.values()];
  for (const group of result) {
    group.rows = [...group.rows].sort(
      (left, right) =>
        right.vote_count - left.vote_count ||
        compareText(left.full_name, right.full_name),
    );
  }
  return result.sort((left, right) => {
    const leftVotes = Math.max(0, ...left.rows.map((row) => row.vote_count));
    const rightVotes = Math.max(0, ...right.rows.map((row) => row.vote_count));
    return (
      rightVotes - leftVotes ||
      compareText(left.courseCode, right.courseCode) ||
      compareText(left.courseTitle, right.courseTitle)
    );
  });
}
