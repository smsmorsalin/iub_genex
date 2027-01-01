import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const rawUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
const rawKey = (
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  ""
).trim();

// Refuse to initialize with a secret/service-role key even if it was misconfigured.
const hasSafePublicKey = Boolean(rawKey) && !rawKey.startsWith("sb_secret_");

export const isSupabaseConfigured = Boolean(rawUrl && hasSafePublicKey);

export function isLocalSupabaseUrl(url: string): boolean {
  try {
    const parsedUrl = new URL(url);
    const isHttp = parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:";
    const isLoopback = ["localhost", "127.0.0.1", "[::1]"].includes(
      parsedUrl.hostname,
    );
    return isHttp && isLoopback;
  } catch {
    return false;
  }
}

export const isLocalSupabase =
  process.env.NODE_ENV === "development" && isLocalSupabaseUrl(rawUrl);

let browserClient: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!browserClient) {
    browserClient = createClient(rawUrl, rawKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        flowType: "pkce",
      },
    });
  }
  return browserClient;
}

export function requireSupabase(): SupabaseClient {
  const client = getSupabase();
  if (!client) {
    throw new Error("Community backend is not configured");
  }
  return client;
}
