import Link from "next/link";
import { ArrowLeft, Clock3 } from "lucide-react";
import type { ReactNode } from "react";

export function ComingSoon({
  icon,
  title,
  description,
  bullets,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  bullets: string[];
}) {
  return (
    <div className="card animate-in overflow-hidden p-8 sm:p-12">
      <div className="mx-auto flex max-w-xl flex-col items-center text-center">
        <span className="grid h-16 w-16 place-items-center rounded-2xl bg-brand-soft text-brand">
          {icon}
        </span>
        <span className="badge badge-brand mt-5">
          <Clock3 className="h-3 w-3" /> Planned feature
        </span>
        <h2 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
          {title}
        </h2>
        <p className="mt-3 text-sm leading-6 text-muted">{description}</p>
        <ul className="mt-6 w-full space-y-2 text-left">
          {bullets.map((bullet) => (
            <li
              key={bullet}
              className="card-soft flex items-start gap-2.5 px-4 py-3 text-sm text-ink-2"
            >
              <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
              {bullet}
            </li>
          ))}
        </ul>
        <Link href="/" className="btn btn-secondary mt-7">
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>
      </div>
    </div>
  );
}
