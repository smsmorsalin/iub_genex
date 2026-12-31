import type { Metadata } from "next";
import { PageHeader } from "@/components/page-header";
import { FacultyReviewBoard } from "@/components/community/faculty-review-board";
import { FacultyReviewsSection } from "@/components/community/faculty-reviews-section";
import { FacultyDirectory } from "./faculty-directory";

export const metadata: Metadata = { title: "Faculty Review" };

export default function FacultyPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Faculty Review"
        description="Public student star-vote ranking of faculty by course. Viewing the ranking needs no login or IRAS sync; star-voting requires a verified @iub.edu.bd Google account."
      />
      <div className="space-y-5">
        <FacultyReviewBoard />
        <FacultyReviewsSection />
        <FacultyDirectory />
      </div>
    </div>
  );
}
