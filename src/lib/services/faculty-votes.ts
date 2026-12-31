import type { FacultyRankingRow } from "@/lib/faculty-rankings";
import { requireSupabase } from "@/lib/supabase/client";

type RankingRpcRow = FacultyRankingRow & {
  total_count: number | string;
};

export async function listFacultyRankings(input: {
  query?: string;
  offset?: number;
  limit?: number;
}): Promise<{ items: FacultyRankingRow[]; total: number }> {
  const { data, error } = await requireSupabase().rpc(
    "list_faculty_rankings",
    {
      p_query: input.query ?? "",
      p_offset: input.offset ?? 0,
      p_limit: input.limit ?? 100,
    },
  );
  if (error) throw error;
  const rows = (data ?? []) as RankingRpcRow[];
  return {
    items: rows.map((row) => ({
      faculty_id: row.faculty_id,
      full_name: row.full_name,
      designation: row.designation,
      department_name: row.department_name,
      course_id: row.course_id,
      course_code: row.course_code,
      course_title: row.course_title,
      vote_count: Number(row.vote_count ?? 0),
    })),
    total: Number(rows[0]?.total_count ?? 0),
  };
}

export async function listMyFacultyVotes(): Promise<Set<string>> {
  const { data, error } = await requireSupabase()
    .from("my_faculty_votes")
    .select("faculty_id");
  if (error) throw error;
  return new Set(
    ((data ?? []) as Array<{ faculty_id: string }>).map(
      (row) => row.faculty_id,
    ),
  );
}

export async function toggleFacultyVote(facultyId: string): Promise<{
  voted: boolean;
  vote_count: number;
}> {
  const { data, error } = await requireSupabase().rpc("toggle_faculty_vote", {
    p_faculty_id: facultyId,
  });
  if (error) throw error;
  const result = (data ?? {}) as { voted?: boolean; vote_count?: number };
  return {
    voted: Boolean(result.voted),
    vote_count: Number(result.vote_count ?? 0),
  };
}
