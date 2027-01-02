import type { Metadata } from "next";
import { ProtectedModule } from "@/components/auth/protected-module";
import { FacultyPostsPage } from "@/components/community/faculty-posts-page";
import { PageHeader } from "@/components/page-header";

export const metadata: Metadata = { title: "Temporary Posts" };

export default function TemporaryPostsRoute() {
  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Temporary Posts"
        description="Find project teammates, discuss faculty reviews, and suggest courses. Temporary posts are anonymous, stay live for 7 days, and are then removed automatically. Only an @iub.edu.bd email is allowed as contact info. Posting and commenting require a verified IUB student account; staff accounts can only read."
      />
      <ProtectedModule title="Sign in to explore temporary posts">
        <FacultyPostsPage />
      </ProtectedModule>
    </div>
  );
}
