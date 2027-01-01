import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProtectedModule } from "@/components/auth/protected-module";
import { IdeasBoard } from "@/components/community/ideas-board";

export const metadata: Metadata = { title: "Ideas" };

export default function IdeasPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Ideas"
        description="A moderated ideas board for IUB: post an idea, vote, comment, and track status. Sign in with your verified IUB student Google account to participate; staff accounts are read-only."
      />
      <ProtectedModule title="Sign in to explore ideas">
        <IdeasBoard />
      </ProtectedModule>
    </div>
  );
}
