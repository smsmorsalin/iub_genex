"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  BookOpen,
  MessageSquareText,
  Search,
  Send,
  Star,
  Users,
} from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { canSubmitCommunityContent } from "@/lib/auth/permissions";
import { captureError } from "@/lib/monitoring";
import { friendlyError } from "@/lib/supabase/errors";
import {
  listCourses,
  listDepartments,
  listFacultyCourseLinks,
  listMyReviews,
  listPublicReviews,
  listPublishedFaculty,
  submitFacultyReview,
  type CourseRow,
  type Department,
  type FacultyRow,
  type MyFacultyReview,
  type PublicFacultyReview,
} from "@/lib/services/reviews";
import {
  firstIssue,
  reviewSchema,
} from "@/lib/validation/community";
import { ReportButton } from "./report-button";
import {
  EmptyNote,
  ErrorNote,
  LoadMoreButton,
  LoadingRow,
  REVIEW_STATUS_LABELS,
  StatusPill,
  formatCommunityDate,
  statusTone,
} from "./community-ui";

const FACULTY_PAGE = 12;
const REVIEW_PAGE = 10;

function Stars({ rating }: { rating: number }) {
  return (
    <span
      className="inline-flex items-center gap-0.5 text-warning"
      aria-label={`${rating} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={`h-3.5 w-3.5 ${star <= rating ? "fill-current" : "opacity-30"}`}
        />
      ))}
    </span>
  );
}

export function FacultyCommunity({
  hideDirectory = false,
}: {
  hideDirectory?: boolean;
}) {
  const { status, access } = useAuth();
  const readOnly =
    status === "authenticated" && !canSubmitCommunityContent(access);
  const [faculty, setFaculty] = useState<FacultyRow[]>([]);
  const [facultyTotal, setFacultyTotal] = useState(0);
  const [facultyLoading, setFacultyLoading] = useState(false);
  const [facultyError, setFacultyError] = useState<string | null>(null);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [courses, setCourses] = useState<CourseRow[]>([]);
  const [links, setLinks] = useState<Array<{ faculty_id: string; course_id: string }>>([]);
  const [search, setSearch] = useState("");
  const [selectedFacultyId, setSelectedFacultyId] = useState<string>("");

  const [reviews, setReviews] = useState<PublicFacultyReview[]>([]);
  const [reviewsTotal, setReviewsTotal] = useState(0);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewsError, setReviewsError] = useState<string | null>(null);
  const [reviewFilterFacultyId, setReviewFilterFacultyId] = useState("");

  const [myReviews, setMyReviews] = useState<MyFacultyReview[]>([]);
  const [myReviewsTotal, setMyReviewsTotal] = useState(0);
  const [myReviewsLoading, setMyReviewsLoading] = useState(false);
  const [myReviewsError, setMyReviewsError] = useState<string | null>(null);

  const [formFacultyId, setFormFacultyId] = useState("");
  const [formCourseId, setFormCourseId] = useState("");
  const [semester, setSemester] = useState("");
  const [rating, setRating] = useState(5);
  const [reviewText, setReviewText] = useState("");
  const [formBusy, setFormBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [myOpen, setMyOpen] = useState(false);
  const [formOpen, setFormOpen] = useState(false);

  const loadFaculty = useCallback(async (offset: number) => {
    setFacultyLoading(true);
    setFacultyError(null);
    try {
      const result = await listPublishedFaculty(offset, FACULTY_PAGE);
      if (offset === 0) {
        setFaculty(result.items);
        setFacultyTotal(result.total);
        const [deptResult, courseResult] = await Promise.all([
          listDepartments(0, 200),
          listCourses(0, 200),
        ]);
        setDepartments(deptResult.items);
        setCourses(courseResult.items);
        const loadedLinks = await listFacultyCourseLinks(
          result.items.map((item) => item.id),
        );
        setLinks(loadedLinks);
      } else {
        setFaculty((current) => [...current, ...result.items]);
        const moreLinks = await listFacultyCourseLinks(
          result.items.map((item) => item.id),
        );
        setLinks((current) => [...current, ...moreLinks]);
      }
    } catch (caught) {
      captureError(caught);
      setFacultyError(friendlyError(caught));
    } finally {
      setFacultyLoading(false);
    }
  }, []);

  const loadReviews = useCallback(
    async (offset: number, facultyId: string) => {
      setReviewsLoading(true);
      setReviewsError(null);
      try {
        const result = await listPublicReviews({
          facultyId: facultyId || undefined,
          offset,
          limit: REVIEW_PAGE,
        });
        setReviews((current) =>
          offset === 0 ? result.items : [...current, ...result.items],
        );
        setReviewsTotal(result.total);
      } catch (caught) {
        captureError(caught);
        setReviewsError(friendlyError(caught));
      } finally {
        setReviewsLoading(false);
      }
    },
    [],
  );

  const loadMyReviews = useCallback(async (offset: number) => {
    setMyReviewsLoading(true);
    setMyReviewsError(null);
    try {
      const result = await listMyReviews(offset, REVIEW_PAGE);
      setMyReviews((current) =>
        offset === 0 ? result.items : [...current, ...result.items],
      );
      setMyReviewsTotal(result.total);
    } catch (caught) {
      captureError(caught);
      setMyReviewsError(friendlyError(caught));
    } finally {
      setMyReviewsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadFaculty(0);
    });
    return () => {
      active = false;
    };
  }, [loadFaculty]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void loadReviews(0, reviewFilterFacultyId);
    });
    return () => {
      active = false;
    };
  }, [loadReviews, reviewFilterFacultyId]);

  useEffect(() => {
    if (!myOpen) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void loadMyReviews(0);
    });
    return () => {
      active = false;
    };
  }, [myOpen, loadMyReviews]);

  const departmentMap = useMemo(
    () => new Map(departments.map((dept) => [dept.id, dept.name])),
    [departments],
  );
  const courseMap = useMemo(
    () => new Map(courses.map((course) => [course.id, course])),
    [courses],
  );
  const coursesByFaculty = useMemo(() => {
    const map = new Map<string, CourseRow[]>();
    for (const link of links) {
      const course = courseMap.get(link.course_id);
      if (!course) continue;
      const list = map.get(link.faculty_id) ?? [];
      list.push(course);
      map.set(link.faculty_id, list);
    }
    return map;
  }, [links, courseMap]);

  const filteredFaculty = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return faculty;
    return faculty.filter((item) => {
      const dept = item.department_id
        ? departmentMap.get(item.department_id) ?? ""
        : "";
      return (
        item.full_name.toLowerCase().includes(query) ||
        (item.designation ?? "").toLowerCase().includes(query) ||
        dept.toLowerCase().includes(query)
      );
    });
  }, [faculty, search, departmentMap]);

  const formCourses = coursesByFaculty.get(formFacultyId) ?? [];
  const selectedFacultyCourses = selectedFacultyId
    ? coursesByFaculty.get(selectedFacultyId) ?? []
    : [];

  async function handleSubmitReview(event: FormEvent) {
    event.preventDefault();
    if (readOnly) {
      setFormError("Admins and moderators cannot submit community content");
      return;
    }
    const parsed = reviewSchema.safeParse({
      facultyId: formFacultyId,
      courseId: formCourseId,
      semester,
      rating,
      reviewText,
    });
    if (!parsed.success) {
      setFormError(firstIssue(parsed.error));
      return;
    }
    setFormBusy(true);
    setFormError(null);
    setFormNotice(null);
    try {
      await submitFacultyReview(parsed.data);
      setReviewText("");
      setSemester("");
      setRating(5);
      setFormOpen(false);
      setFormNotice(
        "Review submitted anonymously for moderation. If published, your name is never shown.",
      );
      if (myOpen) await loadMyReviews(0);
    } catch (caught) {
      captureError(caught);
      setFormError(friendlyError(caught));
    } finally {
      setFormBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      {!hideDirectory && (
      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <Users className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="eyebrow">Community directory</p>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                Published faculty & courses
              </h2>
            </div>
          </div>
          <span className="badge">{facultyTotal} listed</span>
        </div>
        <p className="mt-2 text-[11px] leading-5 text-muted">
          Directory entries come from official IUB sources added by moderators.
          Missing details are left blank, never guessed. Always verify with
          official IUB pages.
        </p>
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            className="input h-9 pl-9 text-xs"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Filter loaded faculty by name, department, or designation"
            aria-label="Filter faculty"
          />
        </div>

        {facultyError && (
          <div className="mt-3">
            <ErrorNote
              message={facultyError}
              onRetry={() => void loadFaculty(0)}
            />
          </div>
        )}
        {facultyLoading && faculty.length === 0 ? (
          <LoadingRow label="Loading faculty..." />
        ) : filteredFaculty.length === 0 ? (
          <div className="mt-3">
            <EmptyNote>
              {faculty.length === 0
                ? "No published faculty entries yet. Moderators add these only from official IUB sources."
                : "No loaded faculty match that filter."}
            </EmptyNote>
          </div>
        ) : (
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {filteredFaculty.map((item) => {
              const linkedCourses = coursesByFaculty.get(item.id) ?? [];
              const active = selectedFacultyId === item.id;
              return (
                <li
                  key={item.id}
                  className="card-soft flex flex-col gap-2 p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink">
                        {item.full_name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {[item.designation, item.department_id
                          ? departmentMap.get(item.department_id)
                          : null]
                          .filter(Boolean)
                          .join(" · ") || "Details not recorded"}
                      </p>
                    </div>
                    {item.profile_url && (
                      <a
                        href={item.profile_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="focus-ring rounded text-[11px] font-medium text-brand underline underline-offset-2"
                      >
                        Official page
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {linkedCourses.length === 0 ? (
                      <span className="text-[10px] text-muted">
                        No linked courses
                      </span>
                    ) : (
                      linkedCourses.map((course) => (
                        <span
                          key={course.id}
                          className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand"
                        >
                          {course.course_code}
                        </span>
                      ))
                    )}
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedFacultyId((current) =>
                          current === item.id ? "" : item.id,
                        )
                      }
                      aria-pressed={active}
                      className="btn btn-secondary h-7 px-2.5 text-[11px]"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      {active ? "Showing courses" : "View courses"}
                    </button>
                    {!readOnly && (
                      <button
                        type="button"
                        onClick={() => {
                          setFormFacultyId(item.id);
                          setFormCourseId(
                            (coursesByFaculty.get(item.id) ?? [])[0]?.id ?? "",
                          );
                          setFormOpen(true);
                          setFormNotice(null);
                        }}
                        className="btn btn-ghost h-7 px-2.5 text-[11px] text-brand"
                      >
                        Write review
                      </button>
                    )}
                  </div>
                  {active && (
                    <ul className="mt-1 space-y-1 rounded-xl border border-line bg-surface-2/60 p-2.5 text-[11px] text-ink-2">
                      {selectedFacultyCourses.length === 0 ? (
                        <li className="text-muted">
                          No courses are linked to this faculty member yet.
                        </li>
                      ) : (
                        selectedFacultyCourses.map((course) => (
                          <li key={course.id}>
                            <span className="font-mono font-semibold text-brand">
                              {course.course_code}
                            </span>{" "}
                            {course.course_title}
                          </li>
                        ))
                      )}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-4">
          <LoadMoreButton
            loaded={faculty.length}
            total={facultyTotal}
            loading={facultyLoading}
            onMore={() => void loadFaculty(faculty.length)}
          />
        </div>
      </section>
      )}

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
              <MessageSquareText className="h-[18px] w-[18px]" />
            </span>
            <div>
              <p className="eyebrow">Anonymous reviews</p>
              <h2 className="text-base font-semibold tracking-tight text-ink">
                Published reviews
              </h2>
            </div>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() => {
                setFormOpen((open) => !open);
                setFormNotice(null);
              }}
              className="btn btn-primary h-9 px-3 text-xs"
            >
              <Send className="h-3.5 w-3.5" />
              {formOpen ? "Close review form" : "Write a review"}
            </button>
          )}
        </div>
        <p className="mt-2 text-[11px] leading-5 text-muted">
          {readOnly
            ? "Read-only staff view: admin and moderator accounts can read published faculty reviews but cannot submit reviews or reports."
            : "Reviews are anonymous to other students and moderators. A private identity record is kept only for abuse handling and moderation. One review per student is not verified beyond your IUB account."}
        </p>

        {formNotice && (
          <p
            role="status"
            className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--success)_28%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3.5 py-2.5 text-xs text-ink-2"
          >
            {formNotice}
          </p>
        )}

        {formOpen && !readOnly && (
          <form
            onSubmit={handleSubmitReview}
            noValidate
            className="card-soft mt-4 grid gap-3 p-3.5 sm:grid-cols-2"
          >
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-ink-2">
                Faculty member
              </span>
              <select
                className="input h-9 text-xs"
                value={formFacultyId}
                onChange={(event) => {
                  const nextId = event.target.value;
                  setFormFacultyId(nextId);
                  setFormCourseId(
                    (coursesByFaculty.get(nextId) ?? [])[0]?.id ?? "",
                  );
                  setFormError(null);
                }}
              >
                <option value="">Select faculty</option>
                {faculty.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.full_name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-ink-2">Course</span>
              <select
                className="input h-9 text-xs"
                value={formCourseId}
                onChange={(event) => {
                  setFormCourseId(event.target.value);
                  setFormError(null);
                }}
              >
                <option value="">Select course</option>
                {formCourses.map((course) => (
                  <option key={course.id} value={course.id}>
                    {course.course_code} — {course.course_title}
                  </option>
                ))}
              </select>
              {formFacultyId && formCourses.length === 0 && (
                <span className="mt-1 block text-[10px] text-muted">
                  That faculty member has no linked courses yet.
                </span>
              )}
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-ink-2">
                Semester / term
              </span>
              <input
                className="input h-9 text-xs"
                value={semester}
                maxLength={30}
                onChange={(event) => {
                  setSemester(event.target.value);
                  setFormError(null);
                }}
                placeholder="e.g. Spring 2025 or Summer 2025"
              />
            </label>
            <label className="block text-xs">
              <span className="mb-1 block font-medium text-ink-2">
                Overall rating (1-5)
              </span>
              <select
                className="input h-9 text-xs"
                value={rating}
                onChange={(event) => setRating(Number(event.target.value))}
              >
                {[5, 4, 3, 2, 1].map((value) => (
                  <option key={value} value={value}>
                    {value} / 5
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs sm:col-span-2">
              <span className="mb-1 block font-medium text-ink-2">
                Review
              </span>
              <textarea
                className="input min-h-[108px] text-xs leading-5"
                value={reviewText}
                maxLength={5000}
                onChange={(event) => {
                  setReviewText(event.target.value);
                  setFormError(null);
                }}
                placeholder="Share specific, respectful feedback about the course experience (20-5000 characters). Do not include personal attacks, private data, or your name."
              />
            </label>
            {formError && (
              <p role="alert" className="text-[11px] text-danger sm:col-span-2">
                {formError}
              </p>
            )}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <button
                type="submit"
                disabled={formBusy}
                className="btn btn-primary h-8 px-3 text-xs"
              >
                {formBusy ? "Submitting..." : "Submit review"}
              </button>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="btn btn-ghost h-8 px-3 text-xs"
              >
                Cancel
              </button>
            </div>
            <p className="text-[11px] leading-5 text-muted sm:col-span-2">
              Up to 5 reviews per day. Bad words and abuse are not allowed.
            </p>
          </form>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-[11px] text-muted">
            Filter reviews
            <select
              className="input h-8 text-[11px]"
              value={reviewFilterFacultyId}
              onChange={(event) =>
                setReviewFilterFacultyId(event.target.value)
              }
            >
              <option value="">All faculty</option>
              {faculty.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.full_name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {reviewsError && (
          <div className="mt-3">
            <ErrorNote
              message={reviewsError}
              onRetry={() => void loadReviews(0, reviewFilterFacultyId)}
            />
          </div>
        )}

        <div className="mt-3 space-y-3">
          {reviewsLoading && reviews.length === 0 ? (
            <LoadingRow label="Loading reviews..." />
          ) : reviews.length === 0 ? (
            <EmptyNote>
              No published reviews yet. Submitted reviews appear after
              moderation.
            </EmptyNote>
          ) : (
            <ul className="space-y-3">
              {reviews.map((review) => (
                <li key={review.id} className="card-soft p-3.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-ink">
                      {review.faculty_name}
                    </span>
                    <span className="badge">
                      {review.course_code}
                    </span>
                    <Stars rating={review.rating} />
                    <span className="ml-auto text-[10px] text-muted">
                      {review.semester} ·{" "}
                      {formatCommunityDate(review.created_at)}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-muted">
                    {review.course_title}
                  </p>
                  <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-2">
                    {review.review_text}
                  </p>
                  <div className="mt-1.5">
                    <ReportButton targetType="review" targetId={review.id} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-4">
          <LoadMoreButton
            loaded={reviews.length}
            total={reviewsTotal}
            loading={reviewsLoading}
            onMore={() => void loadReviews(reviews.length, reviewFilterFacultyId)}
          />
        </div>

        {!readOnly && (
        <div className="mt-5 border-t border-line pt-4">
          <button
            type="button"
            onClick={() => setMyOpen((open) => !open)}
            className="btn btn-secondary h-8 px-3 text-xs"
          >
            {myOpen ? "Hide my reviews" : "Show my submitted reviews"}
          </button>
          {myOpen && (
            <div className="mt-3 space-y-2.5">
              {myReviewsError && (
                <ErrorNote
                  message={myReviewsError}
                  onRetry={() => void loadMyReviews(0)}
                />
              )}
              {myReviewsLoading && myReviews.length === 0 ? (
                <LoadingRow label="Loading your reviews..." />
              ) : myReviews.length === 0 ? (
                <EmptyNote>You have not submitted any reviews yet.</EmptyNote>
              ) : (
                <ul className="space-y-2.5">
                  {myReviews.map((review) => (
                    <li key={review.id} className="card-soft p-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusPill
                          label={
                            REVIEW_STATUS_LABELS[review.status] ?? review.status
                          }
                          tone={statusTone(review.status)}
                        />
                        <span className="text-xs font-semibold text-ink">
                          {review.faculty_name}
                        </span>
                        <span className="badge">{review.course_code}</span>
                        <span className="ml-auto text-[10px] text-muted">
                          {formatCommunityDate(review.created_at)}
                        </span>
                      </div>
                      <p className="mt-2 whitespace-pre-line text-xs leading-5 text-ink-2">
                        {review.review_text}
                      </p>
                    </li>
                  ))}
                </ul>
              )}
              <LoadMoreButton
                loaded={myReviews.length}
                total={myReviewsTotal}
                loading={myReviewsLoading}
                onMore={() => void loadMyReviews(myReviews.length)}
              />
            </div>
          )}
        </div>
        )}
      </section>
    </div>
  );
}
