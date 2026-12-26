import type { Metadata } from "next";
import { UserRound } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Advisor" };

export default function AdvisorPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Campus"
        title="Advisor"
        description="Official advisor details with a source link and last-checked date — never guessed."
      />
      <ComingSoon
        icon={<UserRound className="h-8 w-8" />}
        title="Advisor directory is planned"
        description="Details will be added only by an admin from official iub.ac.bd pages, with a clear source and verification date."
        bullets={[
          "Name, designation, department, email, and office from official IUB pages.",
          "Every entry shows its source link and a last-checked date.",
          "When a detail is missing, show 'not found' instead of guessing.",
          "Admin updates with a review log; students can suggest corrections.",
        ]}
      />
    </div>
  );
}
