"use client";

import { ProtectedModule } from "@/components/auth/protected-module";
import { useAuth } from "@/components/auth/auth-provider";
import { isSupabaseConfigured } from "@/lib/supabase/client";
import { FacultyCommunity } from "./faculty-community";

export function FacultyReviewsSection() {
  const { status } = useAuth();
  if (!isSupabaseConfigured || status === "error") return null;
  return (
    <ProtectedModule title="Sign in to write or view anonymous course reviews">
      <FacultyCommunity hideDirectory />
    </ProtectedModule>
  );
}
