import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProtectedModule } from "@/components/auth/protected-module";
import { ModeratorPortal } from "@/components/moderator/moderator-portal";

export const metadata: Metadata = {
  title: "Restricted",
  robots: { index: false, follow: false },
};

export default function ModeratorPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Moderator"
        description="Private moderation queues filtered by the permissions granted to your account."
      />
      <ProtectedModule title="Sign in to continue" scope="operations">
        <ModeratorPortal />
      </ProtectedModule>
    </div>
  );
}
