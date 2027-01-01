import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { ProtectedModule } from "@/components/auth/protected-module";
import { AdminPortal } from "@/components/admin/admin-portal";

export const metadata: Metadata = {
  title: "Restricted",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Operations"
        title="Admin"
        description="Private platform-owner console for community operations."
      />
      <ProtectedModule title="Sign in to continue" scope="operations">
        <AdminPortal />
      </ProtectedModule>
    </div>
  );
}
