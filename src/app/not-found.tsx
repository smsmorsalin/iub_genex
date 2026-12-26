import Link from "next/link";
import { ArrowLeft, Sparkles } from "lucide-react";

export default function NotFound() {
  return (
    <div className="card mx-auto mt-10 grid max-w-lg place-items-center p-10 text-center">
      <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-soft text-brand">
        <Sparkles className="h-7 w-7" />
      </span>
      <p className="eyebrow mt-4">404</p>
      <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink">
        This page does not exist yet
      </h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        The link may be old, or the feature is still on the roadmap. Head back
        to your workspace.
      </p>
      <Link href="/" className="btn btn-primary mt-6">
        <ArrowLeft className="h-4 w-4" /> Back to dashboard
      </Link>
    </div>
  );
}
