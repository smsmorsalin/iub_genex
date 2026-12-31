import { describe, expect, it } from "vitest";
import {
  groupFacultyRankings,
  type FacultyRankingRow,
} from "./faculty-rankings";

function row(
  overrides: Partial<FacultyRankingRow> &
    Pick<FacultyRankingRow, "faculty_id" | "full_name">,
): FacultyRankingRow {
  return {
    designation: null,
    department_name: null,
    course_id: "course-1",
    course_code: "CSE100",
    course_title: "Computer Programming I",
    vote_count: 0,
    ...overrides,
  };
}

describe("groupFacultyRankings", () => {
  it("orders faculty by vote count inside each course and courses by top votes", () => {
    const groups = groupFacultyRankings([
      row({
        faculty_id: "f1",
        full_name: "Demo Faculty One",
        vote_count: 4,
      }),
      row({
        faculty_id: "f2",
        full_name: "Demo Faculty Two",
        vote_count: 9,
      }),
      row({
        faculty_id: "f3",
        full_name: "Demo Faculty Three",
        course_id: "course-2",
        course_code: "CSE200",
        course_title: "Data Structures",
        vote_count: 12,
      }),
    ]);

    expect(groups.map((group) => group.courseCode)).toEqual([
      "CSE200",
      "CSE100",
    ]);
    expect(
      groups[1].rows.map((entry) => [entry.full_name, entry.vote_count]),
    ).toEqual([
      ["Demo Faculty Two", 9],
      ["Demo Faculty One", 4],
    ]);
  });

  it("keeps faculty without an active course under one fallback group", () => {
    const groups = groupFacultyRankings([
      row({
        faculty_id: "f1",
        full_name: "Demo Faculty One",
        course_id: null,
        course_code: null,
        course_title: null,
        vote_count: 1,
      }),
    ]);

    expect(groups).toHaveLength(1);
    expect(groups[0].key).toBe("unlinked");
    expect(groups[0].rows[0].full_name).toBe("Demo Faculty One");
  });
});
