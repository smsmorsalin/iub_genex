import { cn } from "@/lib/cn";
import type { GradeValue } from "@/lib/grades";

function tone(grade: GradeValue) {
  if (grade === "A" || grade === "A-") return "badge-success";
  if (grade === "B+" || grade === "B" || grade === "B-") return "badge-brand";
  if (
    grade === "C+" ||
    grade === "C" ||
    grade === "C-" ||
    grade === "D+" ||
    grade === "D"
  ) {
    return "badge-warning";
  }
  if (grade === "F") return "badge-danger";
  return "";
}

export function GradeBadge({
  grade,
  className,
}: {
  grade: GradeValue;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "badge justify-center font-mono text-[11px] font-bold",
        tone(grade),
        className,
      )}
    >
      {grade}
    </span>
  );
}
