import Link from "next/link";
import { PageHeader } from "@/components/page-header";

export default function PrivacyPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="IUB Genex Bridge"
        title="Privacy policy"
        description="How the IUB Genex Bridge extension and the IUB Genex app handle IRAS and community data."
      />

      <section className="card space-y-5 p-5 sm:p-6">
        <p className="text-xs text-muted">Last updated: December 31, 2026</p>

        <div>
          <h2 className="text-sm font-semibold text-ink">IRAS sign-in</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            When you choose Sync from IRAS, you enter your own IRAS ID and
            password in the extension popup. The extension sends the sign-in
            request directly to IRAS over HTTPS; it does not send your password
            to IUB Genex or store it. The extension does not read IRAS cookies.
            It uses the access token returned by IRAS in memory to request your
            academic data and does not save or send that token to IUB Genex.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">
            Academic data accessed
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            At your request, the extension fetches offered and registered
            courses, course sections and schedules, instructor and room
            details when available, grades and attendance counts, degree
            requirement and earned-credit totals, prerequisites, and course
            catalog details. It also keeps the IRAS profile display name and
            student ID to identify whose data was synced. The extension
            sanitizes these responses using an explicit field allowlist and
            drops other profile details, row-level identifiers, and IRAS&apos;s
            official CGPA. IUB Genex calculates CGPA locally from the available
            grades and credits.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">
            Local storage and transfer
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            The sanitized snapshot is temporarily held in the extension&apos;s
            browser session storage. When you request a sync in IUB Genex
            (using the Home sync button or the import page), the extension
            passes it to that page within the same browser. The
            app saves the snapshot and derived grade records in this
            browser&apos;s local storage; the sync does not upload the academic
            snapshot to an IUB Genex server. Browser storage can be read by
            scripts running on the IUB Genex site, so use a trusted browser
            profile and clear saved data on shared devices. The extension does
            not track browsing history or activity on unrelated sites.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">
            Optional community features and diagnostics
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            If community features are enabled, Google sign-in is limited to
            verified @iub.edu.bd accounts. Supabase stores the account display
            name, avatar URL if provided, and community content you submit.
            IRAS credentials and academic snapshots are not sent to the
            community backend. Faculty-review identities are stored separately
            for abuse handling and owner-level moderation; feedback and reports
            are limited to authorized reviewers. If optional Sentry monitoring
            is configured, scrubbed browser error diagnostics may be sent to
            Sentry. These community and diagnostic services are separate from
            the local IRAS sync.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">
            Retention, sharing, and deletion
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            The extension&apos;s temporary snapshot is held in browser session
            storage. Remove the saved IUB Genex copy from Settings or clear the
            site&apos;s browser storage. The extension does not sell or share
            the IRAS snapshot with advertisers or data brokers. Community
            account data can be removed by signing out and requesting removal
            through the project issue tracker.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">Policy changes</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            If our data handling practices change, we will update this policy
            and notify users before collecting or using additional data.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">Contact and status</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            IUB Genex and the Bridge extension are independent, unofficial
            projects and are not affiliated with or endorsed by IUB. For
            questions, contact{" "}
            <a
              href="mailto:smsmorsalin1@gmail.com"
              className="font-medium text-brand underline underline-offset-2"
            >
              smsmorsalin1@gmail.com
            </a>{" "}
            or use the{" "}
            <a
              href="https://github.com/smsmorsalin/iub_genex"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-brand underline underline-offset-2"
            >
              project repository
            </a>
            .
          </p>
        </div>

        <p className="border-t border-line pt-4 text-xs text-muted">
          Return to <Link href="/" className="text-brand underline">IUB Genex</Link>.
        </p>
      </section>
    </div>
  );
}
