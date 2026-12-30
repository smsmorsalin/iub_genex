import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { FacultyDirectory } from "./faculty-directory";

export const metadata: Metadata = { title: "Faculty" };

export default function FacultyPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Faculty"
        description="Faculty names listed in your own IRAS offered sections, plus the planned moderated review system."
      />
      <FacultyDirectory />
    </div>
  );
}
