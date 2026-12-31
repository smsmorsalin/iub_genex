"use client";

import { PageHeader } from "@/components/page-header";
import { ProtectedModule } from "@/components/auth/protected-module";
import { AdvisorCommunity } from "@/components/community/advisor-community";
import { AdvisorSnapshot } from "./advisor-snapshot";

export default function AdvisorPage() {
  return (
    <div>
      <PageHeader
        eyebrow="Campus"
        title="Advisor"
        description="Community advisor directory plus advisor names, degree requirements, earned credits by group, prerequisites, and the program course catalog from your own saved IRAS snapshot. Contact details are added only from official IUB sources — never guessed."
      />

      <ProtectedModule
        title="Sign in to view advisors"
        localFallback={<AdvisorSnapshot />}
      >
        <div className="space-y-5">
          <AdvisorCommunity />
          <AdvisorSnapshot />
        </div>
      </ProtectedModule>
    </div>
  );
}
