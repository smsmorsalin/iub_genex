import { requireSupabase } from "@/lib/supabase/client";

export type ReportTargetType =
  | "idea"
  | "comment"
  | "review"
  | "advisor"
  | "faculty";

export type CommunityReport = {
  id: string;
  target_type: ReportTargetType;
  target_id: string;
  reason: string;
  status: "open" | "assigned" | "resolved" | "dismissed";
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
  reporter_display_name: string;
  assigned_display_name: string;
};

export async function submitReport(input: {
  targetType: ReportTargetType;
  targetId: string;
  reason: string;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc(
    "submit_content_report",
    {
      p_target_type: input.targetType,
      p_target_id: input.targetId,
      p_reason: input.reason,
    },
  );
  if (error) throw error;
  return data as string;
}

export async function listReportsQueue(offset = 0, limit = 25) {
  const { data, error, count } = await requireSupabase()
    .from("moderator_reports_queue")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as CommunityReport[], total: count ?? 0 };
}

export async function countOpenReports(): Promise<number> {
  const { count, error } = await requireSupabase()
    .from("moderator_reports_queue")
    .select("id", { count: "exact", head: true })
    .in("status", ["open", "assigned"]);
  if (error) throw error;
  return count ?? 0;
}

export async function resolveReport(input: {
  reportId: string;
  status: "assigned" | "resolved" | "dismissed";
  note?: string;
}): Promise<void> {
  const { error } = await requireSupabase().rpc("resolve_content_report", {
    p_report_id: input.reportId,
    p_status: input.status,
    p_resolution_note: input.note?.trim() || null,
  });
  if (error) throw error;
}
