import type { Metadata } from "next";
import { Lightbulb } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { ComingSoon } from "@/components/coming-soon";

export const metadata: Metadata = { title: "Ideas" };

export default function IdeasPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Community"
        title="Ideas"
        description="A moderated ideas board to improve IUB: post, vote, comment, and track status."
      />
      <ComingSoon
        icon={<Lightbulb className="h-8 w-8" />}
        title="The ideas board is planned"
        description="It needs account persistence, moderation capacity, and abuse controls before launch. Those come after the local-first core is polished."
        bullets={[
          "Post an idea, one vote per student, and comments.",
          "Sort by votes or newest; statuses: open, possible, planned, done, not possible.",
          "Bad words are blocked in user-written titles, descriptions, and comments; a moderation bot flags and cleans up posts before review (planned, not active yet).",
          "Moderation queue and clear community rules before any public text is shown.",
          "With IUB cooperation later, top-voted ideas can be shared with the university.",
        ]}
      />
    </div>
  );
}
