import Link from "next/link";
import { PageHeader } from "@/components/page-header";

export default function PrivacyPage() {
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="IUB Genex Bridge"
        title="Privacy policy"
        description="How the optional browser extension handles your IRAS sign-in and academic data."
      />

      <section className="card space-y-5 p-5 sm:p-6">
        <div>
          <h2 className="text-sm font-semibold text-ink">IRAS sign-in</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            When you choose Direct sync, your IRAS ID and password are entered
            in the extension popup and sent over HTTPS directly to IRAS. They
            are used in extension memory for that request only. IUB Genex does
            not receive or store your password or IRAS token.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">Imported data</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            The extension keeps a limited snapshot of your offered courses,
            registered courses, attendance counts, catalogue rows, earned
            credits by course group, prerequisites, and program catalog rows in
            browser session storage. It also keeps the IRAS display name and
            student ID returned by your profile so IUB Genex can show whose
            data was fetched; row-level student IDs, email, address, photo,
            and other profile fields are dropped. When transferred to IUB
            Genex, the snapshot is saved in this browser&apos;s local storage,
            and graded rows replace your saved grade records there. Official
            IRAS CGPA is never kept; CGPA is calculated locally from grades and
            credits. The snapshot is not uploaded to an IUB Genex server.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">
            Sharing and deletion
          </h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            The extension does not send this snapshot to analytics or other
            third parties. You can clear the extension snapshot from its popup
            and remove the saved IUB Genex import from the IRAS import page or
            Settings. Do not use the import on a shared device without clearing
            your data afterward.
          </p>
        </div>

        <div>
          <h2 className="text-sm font-semibold text-ink">Project status</h2>
          <p className="mt-1 text-sm leading-6 text-muted">
            IUB Genex and the Bridge extension are unofficial projects and are
            not affiliated with or endorsed by IUB. The extension uses
            undocumented IRAS interfaces which may change. For questions or
            corrections, use the{" "}
            <a
              href="https://github.com/smsmorsalin/iub_genex/issues"
              target="_blank"
              rel="noopener noreferrer"
              className="font-medium text-brand underline underline-offset-2"
            >
              project issue tracker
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
