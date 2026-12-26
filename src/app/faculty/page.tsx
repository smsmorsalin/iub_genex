import type { Metadata } from "next";
import { Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Faculty" };

export default function FacultyPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Faculty"
        description="Structured, anonymous-at-display feedback for courses and faculty, with moderation built in."
      />
      <ComingSoon
        icon={<Users className="h-8 w-8" />}
        title="Faculty reviews and discussion are planned"
        description="This stays unbuilt until moderation, reporting, and correction workflows are ready. The core tools come first."
        bullets={[
          "One review per student, per course, per faculty; anonymous to others but linked to an account for moderation.",
          "Structured ratings: clarity, fairness, workload, grading ease, and helpfulness.",
          "Tags appear only after at least 5 reviews, always with the review count.",
          "Report button, moderator queue, and a way for faculty to reply or request correction.",
          "'Has taken this course' is self-declared unless verified by an authorized import.",
        ]}
      />
    </div>
  );
}
