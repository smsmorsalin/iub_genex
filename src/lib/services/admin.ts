import { requireSupabase } from "@/lib/supabase/client";
import type { AccessInfo, ModeratorPermission } from "@/lib/auth/permissions";

export type AdminUserLookup = {
  id: string;
  display_name: string;
  email: string;
  roles: string[];
  is_owner: boolean;
};

export type ModeratorSummary = {
  user_id: string;
  display_name: string;
  email: string;
  permissions: ModeratorPermission[];
  open_assignments: number;
  completed_assignments: number;
};

export type PendingModeratorInvite = {
  email: string;
  permissions: ModeratorPermission[];
  created_at: string;
};

export type AdminAccessEntry = {
  email: string;
  user_id: string | null;
  display_name: string | null;
  is_confirmed: boolean;
  source: "email" | "user_id";
  is_self: boolean;
  created_at: string;
};

export type DashboardMetrics = {
  users: { total: number; new_7d: number; new_30d: number };
  ideas: {
    total: number;
    pinned: number;
    by_status: Record<string, number>;
  };
  reviews: { total: number; by_status: Record<string, number> };
  feedback: {
    total: number;
    by_status: Record<string, number>;
    by_category: Record<string, number>;
  };
  reports: { total: number; open: number; by_status: Record<string, number> };
  assignments: { open: number; overdue: number; completed: number };
  moderator_workload: Array<{
    display_name: string;
    open: number;
    completed: number;
  }>;
  system_events_7d: Record<string, number>;
};

export type ModeratorAssignment = {
  id: string;
  moderator_id: string;
  task_type: "idea" | "review" | "advisor" | "faculty" | "feedback" | "report";
  task_id: string;
  assigned_at: string;
  due_at: string | null;
  completed_at: string | null;
  notes: string | null;
};

export type AuditLogEntry = {
  id: string;
  actor_id: string;
  action: string;
  target_type: string | null;
  target_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
};

export type SystemEventRow = {
  id: string;
  severity: "info" | "warning" | "error" | "critical";
  source: string;
  event_code: string;
  message: string;
  request_id: string | null;
  created_at: string;
};

export async function getMyAccess(): Promise<AccessInfo> {
  const { data, error } = await requireSupabase().rpc("get_my_access");
  if (error) throw error;
  return data as AccessInfo;
}

export async function updateMyDisplayName(displayName: string): Promise<void> {
  const supabase = requireSupabase();
  const { data: userData, error: userError } = await supabase.auth.getUser();
  if (userError) throw userError;
  if (!userData.user) throw new Error("Authentication required");
  const { error } = await supabase
    .from("profiles")
    .update({ display_name: displayName.trim() })
    .eq("id", userData.user.id);
  if (error) throw error;
}

export async function adminFindUsers(
  query: string,
  limit = 20,
): Promise<AdminUserLookup[]> {
  const { data, error } = await requireSupabase().rpc("admin_find_users", {
    p_query: query,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as AdminUserLookup[];
}

export async function adminListAdminAccess(): Promise<AdminAccessEntry[]> {
  const { data, error } = await requireSupabase().rpc(
    "admin_list_admin_access",
  );
  if (error) throw error;
  return ((data ?? []) as AdminAccessEntry[]).map((row) => ({
    ...row,
    is_confirmed: Boolean(row.is_confirmed),
    is_self: Boolean(row.is_self),
  }));
}

export async function adminGrantAdminEmail(email: string): Promise<void> {
  const { error } = await requireSupabase().rpc("admin_grant_admin_email", {
    p_email: email.trim().toLowerCase(),
  });
  if (error) throw error;
}

export async function adminRevokeAdminEmail(email: string): Promise<void> {
  const { error } = await requireSupabase().rpc("admin_revoke_admin_email", {
    p_email: email.trim().toLowerCase(),
  });
  if (error) throw error;
}

export async function adminGrantModeratorAccess(
  email: string,
  permissions: ModeratorPermission[],
): Promise<string | null> {
  const { data, error } = await requireSupabase().rpc(
    "admin_grant_moderator_access",
    {
      p_email: email.trim().toLowerCase(),
      p_permissions: permissions,
    },
  );
  if (error) throw error;
  return (data as string | null) ?? null;
}

export async function adminListModeratorInvites(): Promise<
  PendingModeratorInvite[]
> {
  const { data, error } = await requireSupabase().rpc(
    "admin_list_moderator_invites",
  );
  if (error) throw error;
  return ((data ?? []) as PendingModeratorInvite[]).map((row) => ({
    ...row,
    permissions: Array.isArray(row.permissions) ? row.permissions : [],
  }));
}

export async function adminRevokeModeratorInvite(email: string): Promise<void> {
  const { error } = await requireSupabase().rpc(
    "admin_revoke_moderator_invite",
    { p_email: email.trim().toLowerCase() },
  );
  if (error) throw error;
}

export async function countOpenAssignments(userId: string): Promise<number> {
  const { count, error } = await requireSupabase()
    .from("moderator_assignments")
    .select("id", { count: "exact", head: true })
    .eq("moderator_id", userId)
    .is("completed_at", null);
  if (error) throw error;
  return count ?? 0;
}

export async function adminListModerators(
  offset = 0,
  limit = 25,
): Promise<{ items: ModeratorSummary[]; total: number }> {
  const { data, error } = await requireSupabase().rpc(
    "admin_list_moderators",
    { p_offset: offset, p_limit: limit },
  );
  if (error) throw error;
  const rows = (data ?? []) as Array<
    ModeratorSummary & { total_count: number | string }
  >;
  return {
    items: rows.map((row) => ({
      user_id: row.user_id,
      display_name: row.display_name,
      email: row.email,
      permissions: row.permissions,
      open_assignments: Number(row.open_assignments),
      completed_assignments: Number(row.completed_assignments),
    })),
    total: Number(rows[0]?.total_count ?? 0),
  };
}

export async function grantModeratorRole(userId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("grant_moderator_role", {
    p_user_id: userId,
  });
  if (error) throw error;
}

export async function revokeModeratorRole(userId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("revoke_moderator_role", {
    p_user_id: userId,
  });
  if (error) throw error;
}

export async function grantModeratorPermission(
  moderatorId: string,
  permission: ModeratorPermission,
): Promise<void> {
  const { error } = await requireSupabase().rpc(
    "grant_moderator_permission",
    { p_moderator_id: moderatorId, p_permission: permission },
  );
  if (error) throw error;
}

export async function revokeModeratorPermission(
  moderatorId: string,
  permission: ModeratorPermission,
): Promise<void> {
  const { error } = await requireSupabase().rpc(
    "revoke_moderator_permission",
    { p_moderator_id: moderatorId, p_permission: permission },
  );
  if (error) throw error;
}

export async function assignModeratorTask(input: {
  moderatorId: string;
  taskType: ModeratorAssignment["task_type"];
  taskId: string;
  dueAt?: string | null;
  notes?: string;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc(
    "assign_moderator_task",
    {
      p_moderator_id: input.moderatorId,
      p_task_type: input.taskType,
      p_task_id: input.taskId,
      p_due_at: input.dueAt || null,
      p_notes: input.notes?.trim() || null,
    },
  );
  if (error) throw error;
  return data as string;
}

export async function completeModeratorTask(assignmentId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("complete_moderator_task", {
    p_assignment_id: assignmentId,
  });
  if (error) throw error;
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  const { data, error } = await requireSupabase().rpc(
    "admin_dashboard_metrics",
  );
  if (error) throw error;
  return data as DashboardMetrics;
}

export async function listMyAssignments(
  userId: string,
  offset = 0,
  limit = 25,
) {
  const { data, error, count } = await requireSupabase()
    .from("moderator_assignments")
    .select("*", { count: "exact" })
    .eq("moderator_id", userId)
    .order("completed_at", { ascending: true, nullsFirst: true })
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("assigned_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return {
    items: (data ?? []) as ModeratorAssignment[],
    total: count ?? 0,
  };
}

export async function listAuditLogs(offset = 0, limit = 25) {
  const { data, error, count } = await requireSupabase()
    .from("admin_activity_logs")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as AuditLogEntry[], total: count ?? 0 };
}

export async function listSystemEvents(offset = 0, limit = 25) {
  const { data, error, count } = await requireSupabase()
    .from("system_events")
    .select("*", { count: "exact" })
    .order("created_at", { ascending: false })
    .range(offset, offset + limit - 1);
  if (error) throw error;
  return { items: (data ?? []) as SystemEventRow[], total: count ?? 0 };
}
