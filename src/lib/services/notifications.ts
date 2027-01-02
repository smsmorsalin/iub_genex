import { requireSupabase } from "@/lib/supabase/client";

export type AccountNotification = {
  id: string;
  title: string;
  body: string;
  kind: "moderation" | "system";
  created_at: string;
  read_at: string | null;
  is_read: boolean;
};

export async function listMyNotifications(
  limit = 50,
): Promise<AccountNotification[]> {
  const { data, error } = await requireSupabase().rpc("list_my_notifications", {
    p_limit: limit,
  });
  if (error) throw error;
  return ((data ?? []) as AccountNotification[]).map((row) => ({
    ...row,
    is_read: Boolean(row.is_read),
  }));
}

export async function markNotificationRead(
  notificationId: string,
): Promise<void> {
  const { error } = await requireSupabase().rpc("mark_notification_read", {
    p_notification_id: notificationId,
  });
  if (error) throw error;
}
