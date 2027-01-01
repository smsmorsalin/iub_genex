import { requireSupabase } from "@/lib/supabase/client";

export type BroadcastAudience = "all" | "admin" | "moderator" | "user";

export type BroadcastSenderRole = "admin" | "moderator";

export type MyBroadcast = {
  id: string;
  title: string;
  body: string;
  audience: BroadcastAudience;
  sender_role: BroadcastSenderRole;
  created_at: string;
  read_at: string | null;
  is_read: boolean;
};

export type SentBroadcast = {
  id: string;
  title: string;
  body: string;
  audience: BroadcastAudience;
  sender_role: BroadcastSenderRole;
  created_at: string;
  read_count: number;
};

export const BROADCAST_AUDIENCES: Array<{
  value: BroadcastAudience;
  label: string;
  description: string;
}> = [
  {
    value: "all",
    label: "Everyone",
    description: "All signed-in app users, including admins and moderators.",
  },
  {
    value: "user",
    label: "Users",
    description: "Regular IUB student accounts without staff access.",
  },
  {
    value: "moderator",
    label: "Moderators",
    description: "Moderator accounts and the platform owner.",
  },
  {
    value: "admin",
    label: "Admins",
    description: "Platform owner accounts only.",
  },
];

export async function sendBroadcast(input: {
  title: string;
  body: string;
  audience: BroadcastAudience;
}): Promise<string> {
  const { data, error } = await requireSupabase().rpc("send_broadcast", {
    p_title: input.title,
    p_body: input.body,
    p_audience: input.audience,
  });
  if (error) throw error;
  return data as string;
}

export async function listMyBroadcasts(limit = 50): Promise<MyBroadcast[]> {
  const { data, error } = await requireSupabase().rpc("list_my_broadcasts", {
    p_limit: limit,
  });
  if (error) throw error;
  return ((data ?? []) as MyBroadcast[]).map((row) => ({
    ...row,
    is_read: Boolean(row.is_read),
  }));
}

export async function listSentBroadcasts(
  limit = 25,
): Promise<SentBroadcast[]> {
  const { data, error } = await requireSupabase().rpc("list_sent_broadcasts", {
    p_limit: limit,
  });
  if (error) throw error;
  return ((data ?? []) as Array<SentBroadcast & { read_count: number | string }>).map(
    (row) => ({
      ...row,
      read_count: Number(row.read_count ?? 0),
    }),
  );
}

export async function markBroadcastRead(messageId: string): Promise<void> {
  const { error } = await requireSupabase().rpc("mark_broadcast_read", {
    p_message_id: messageId,
  });
  if (error) throw error;
}
