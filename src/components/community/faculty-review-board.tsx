"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
} from "react";
import { usePathname } from "next/navigation";
import { Filter, RotateCcw, Search, Star, Users, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-provider";
import { canSubmitCommunityContent } from "@/lib/auth/permissions";
import {
  groupFacultyRankings,
  type FacultyRankingGroup,
  type FacultyRankingRow,
} from "@/lib/faculty-rankings";
import {
  deriveStudentFacultyContext,
  normalizeFacultyCourseCode,
  normalizeFacultyCourseTitle,
} from "@/lib/faculty-student-courses";
import { parseIrasBridgeBundle, type IrasBridgeBundle } from "@/lib/iras";
import { captureError } from "@/lib/monitoring";
import {
  listFacultyRankings,
  listMyFacultyVotes,
  toggleFacultyVote,
} from "@/lib/services/faculty-votes";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";
import { friendlyError } from "@/lib/supabase/errors";
import {
  BackendDownNotice,
  EmptyNote,
  ErrorNote,
  LoadMoreButton,
  LoadingRow,
} from "./community-ui";

const RANKING_PAGE = 100;
const LOCAL_DEMO_RANKINGS: FacultyRankingRow[] = [
  {
    faculty_id: "local-demo-faculty-a",
    full_name: "Demo Faculty A (fictional)",
    designation: "Demo designation",
    department_name: "Demo Department of Computing (fictional)",
    course_id: "local-demo-course-101",
    course_code: "DEMO101",
    course_title: "Demo Introduction to Programming",
    vote_count: 7,
  },
  {
    faculty_id: "local-demo-faculty-b",
    full_name: "Demo Faculty B (fictional)",
    designation: "Demo designation",
    department_name: "Demo Department of Computing (fictional)",
    course_id: "local-demo-course-101",
    course_code: "DEMO101",
    course_title: "Demo Introduction to Programming",
    vote_count: 3,
  },
  {
    faculty_id: "local-demo-faculty-b",
    full_name: "Demo Faculty B (fictional)",
    designation: "Demo designation",
    department_name: "Demo Department of Business (fictional)",
    course_id: "local-demo-course-210",
    course_code: "DEMO210",
    course_title: "Demo Principles of Management",
    vote_count: 5,
  },
];
const CAN_SHOW_LOCAL_DEMO = process.env.NODE_ENV !== "production";

function getLocalDemoRankings(query: string): FacultyRankingRow[] {
  const normalizedQuery = query.trim().toLocaleLowerCase("en");
  return LOCAL_DEMO_RANKINGS.filter((row) =>
    [
      row.full_name,
      row.designation,
      row.department_name,
      row.course_code,
      row.course_title,
    ]
      .join(" ")
      .toLocaleLowerCase("en")
      .includes(normalizedQuery),
  );
}

type CourseFilter = "all" | "my" | "voted";

const FILTER_LABELS: Record<CourseFilter, string> = {
  all: "All courses",
  my: "My departmental courses only",
  voted: "Voted by me",
};

function isBackendDownError(caught: unknown): boolean {
  const message =
    caught instanceof Error
      ? caught.message
      : typeof caught === "object" && caught && "message" in caught
        ? String((caught as { message?: unknown }).message ?? "")
        : String(caught ?? "");
  return /failed to fetch|networkerror|load failed|fetch failed|timeout|abort|community backend is not configured/i.test(
    message,
  );
}

function RankingGroupCard({
  group,
  myVotes,
  votingId,
  voteDisabledBase,
  onVote,
}: {
  group: FacultyRankingGroup;
  myVotes: Set<string>;
  votingId: string | null;
  voteDisabledBase: boolean;
  onVote: (facultyId: string) => void;
}) {
  return (
    <div className="card-soft p-3.5">
      <div className="flex flex-wrap items-center gap-2">
        <Users className="h-4 w-4 shrink-0 text-brand" />
        <h3 className="min-w-0 text-sm font-semibold tracking-tight text-ink">
          {group.courseCode}
          {group.key !== "unlinked" && group.courseTitle
            ? ` (${group.courseTitle})`
            : ""}
        </h3>
      </div>
      <ul className="mt-2 divide-y divide-line">
        {group.rows.map((row, index) => {
          const voted = myVotes.has(row.faculty_id);
          const topVoted = index === 0 && row.vote_count > 0;
          const voteDisabled =
            voteDisabledBase || votingId !== null;
          return (
            <li
              key={`${row.faculty_id}:${row.course_id ?? "none"}`}
              className="flex flex-wrap items-center gap-3 py-2.5 first:pt-1 last:pb-0"
            >
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="text-xs font-semibold text-ink">
                    {row.full_name}
                  </p>
                  {topVoted && (
                    <span className="badge badge-success">Top voted</span>
                  )}
                </div>
                <p className="mt-0.5 text-[10px] text-muted">
                  {[row.designation, row.department_name]
                    .filter(Boolean)
                    .join(" · ") || "Details not recorded"}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="min-w-[54px] text-right text-[11px] font-medium text-ink-2">
                  {row.vote_count}{" "}
                  {row.vote_count === 1 ? "star" : "stars"}
                </span>
                <button
                  type="button"
                  onClick={() => onVote(row.faculty_id)}
                  disabled={voteDisabled}
                  aria-pressed={voted}
                  aria-label={
                    voted
                      ? `Remove your star vote for ${row.full_name}`
                      : `Vote for ${row.full_name} with a star`
                  }
                  title={voted ? "Remove your vote" : "Vote with a star"}
                  className={[
                    "focus-ring grid h-8 w-8 shrink-0 place-items-center rounded-lg border transition",
                    voted
                      ? "border-[color-mix(in_srgb,var(--warning)_45%,transparent)] bg-[color-mix(in_srgb,var(--warning)_12%,transparent)] text-warning"
                      : "border-line bg-surface-2 text-muted hover:border-[color-mix(in_srgb,var(--warning)_45%,transparent)] hover:text-warning",
                    "disabled:cursor-not-allowed disabled:opacity-60",
                  ].join(" ")}
                >
                  <Star
                    className={`h-4 w-4 ${voted ? "fill-current" : ""}`}
                  />
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function FacultyReviewBoard() {
  const { configured, status, access, signIn, busy } = useAuth();
  const pathname = usePathname();
  const canVote =
    status === "authenticated" && canSubmitCommunityContent(access);
  const staffReadOnly = status === "authenticated" && !canVote;
  const [showLocalDemo, setShowLocalDemo] = useState(
    CAN_SHOW_LOCAL_DEMO && !configured,
  );
  const [storedBundle, , bundleReady] = useStoredState<IrasBridgeBundle | null>(
    STORAGE_KEYS.irasBundle,
    null,
  );

  const [queryInput, setQueryInput] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const [filterMode, setFilterMode] = useState<CourseFilter>("all");
  const [filterOpen, setFilterOpen] = useState(false);
  const [rows, setRows] = useState<FacultyRankingRow[]>(
    showLocalDemo ? LOCAL_DEMO_RANKINGS : [],
  );
  const [total, setTotal] = useState(
    showLocalDemo ? LOCAL_DEMO_RANKINGS.length : 0,
  );
  const [loading, setLoading] = useState(false);
  const [backendDown, setBackendDown] = useState(!configured && !showLocalDemo);
  const [actionError, setActionError] = useState<string | null>(null);
  const [myVotes, setMyVotes] = useState<Set<string>>(new Set());
  const [votingId, setVotingId] = useState<string | null>(null);

  const studentContext = useMemo(() => {
    if (!bundleReady || !storedBundle) {
      return deriveStudentFacultyContext(null);
    }
    const parsed = parseIrasBridgeBundle(storedBundle);
    return deriveStudentFacultyContext(parsed.ok ? parsed.bundle : null);
  }, [bundleReady, storedBundle]);

  const loadRankings = useCallback(
    async (offset: number, query: string) => {
      if (!configured) {
        if (CAN_SHOW_LOCAL_DEMO) {
          const demoRows = getLocalDemoRankings(query);
          setShowLocalDemo(true);
          setRows(demoRows);
          setTotal(demoRows.length);
          setBackendDown(false);
          return;
        }
        setBackendDown(true);
        return;
      }
      setLoading(true);
      setBackendDown(false);
      try {
        const result = await listFacultyRankings({
          query,
          offset,
          limit: RANKING_PAGE,
        });
        setShowLocalDemo(false);
        setRows((current) =>
          offset === 0 ? result.items : [...current, ...result.items],
        );
        setTotal(result.total);
      } catch (caught) {
        captureError(caught);
        if (CAN_SHOW_LOCAL_DEMO) {
          const demoRows = getLocalDemoRankings(query);
          setShowLocalDemo(true);
          setRows(demoRows);
          setTotal(demoRows.length);
        }
        setBackendDown(true);
      } finally {
        setLoading(false);
      }
    },
    [configured],
  );

  useEffect(() => {
    if (!configured && !CAN_SHOW_LOCAL_DEMO) return;
    let active = true;
    queueMicrotask(() => {
      if (active) void loadRankings(0, activeQuery);
    });
    return () => {
      active = false;
    };
  }, [activeQuery, configured, loadRankings]);

  useEffect(() => {
    if (!configured) return;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      if (!canVote) {
        setMyVotes(new Set());
        return;
      }
      void listMyFacultyVotes()
        .then((votes) => {
          if (active) setMyVotes(votes);
        })
        .catch(() => {
          if (active) setMyVotes(new Set());
        });
    });
    return () => {
      active = false;
    };
  }, [configured, canVote]);

  const groups = useMemo(() => groupFacultyRankings(rows), [rows]);
  const myGroups = useMemo(
    () =>
      groups.filter((group) => {
        if (group.key === "unlinked" || !group.courseCode) return false;
        const code = normalizeFacultyCourseCode(group.courseCode);
        const title = normalizeFacultyCourseTitle(group.courseTitle);
        return (
          studentContext.myCourseKeys.has(code) ||
          (Boolean(title) && studentContext.myCourseTitleKeys.has(title))
        );
      }),
    [
      groups,
      studentContext.myCourseKeys,
      studentContext.myCourseTitleKeys,
    ],
  );
  const otherGroups = useMemo(() => {
    const myKeys = new Set(myGroups.map((group) => group.key));
    return groups.filter((group) => !myKeys.has(group.key));
  }, [groups, myGroups]);
  const votedGroups = useMemo(
    () =>
      groups.filter((group) =>
        group.rows.some((row) => myVotes.has(row.faculty_id)),
      ),
    [groups, myVotes],
  );
  const filteredGroups =
    filterMode === "my"
      ? myGroups
      : filterMode === "voted"
        ? votedGroups
        : groups;

  function handleSearch(event: FormEvent) {
    event.preventDefault();
    const nextQuery = queryInput.trim();
    setActionError(null);
    if (nextQuery === activeQuery) {
      void loadRankings(0, nextQuery);
    } else {
      setActiveQuery(nextQuery);
    }
  }

  function handleClearSearch() {
    setQueryInput("");
    setActionError(null);
    if (activeQuery === "") {
      void loadRankings(0, "");
    } else {
      setActiveQuery("");
    }
  }

  function handleReset() {
    setQueryInput("");
    setFilterMode("all");
    setFilterOpen(false);
    setActionError(null);
    if (activeQuery === "") {
      void loadRankings(0, "");
    } else {
      setActiveQuery("");
    }
  }

  async function handleVote(facultyId: string) {
    if (status === "signed_out") {
      void signIn(pathname || "/faculty");
      return;
    }
    if (status === "unauthorized") {
      setActionError(
        "Only verified @iub.edu.bd Google accounts can star-vote for faculty.",
      );
      return;
    }
    if (status !== "authenticated" || votingId) return;
    if (!canVote) {
      setActionError(
        staffReadOnly
          ? "Admins and moderators can view faculty rankings but cannot vote."
          : "Only verified @iub.edu.bd Google accounts can star-vote for faculty.",
      );
      return;
    }

    setVotingId(facultyId);
    setActionError(null);
    try {
      const result = await toggleFacultyVote(facultyId);
      setRows((current) =>
        current.map((row) =>
          row.faculty_id === facultyId
            ? { ...row, vote_count: result.vote_count }
            : row,
        ),
      );
      setMyVotes((current) => {
        const next = new Set(current);
        if (result.voted) next.add(facultyId);
        else next.delete(facultyId);
        return next;
      });
    } catch (caught) {
      captureError(caught);
      if (isBackendDownError(caught)) {
        setBackendDown(true);
      } else {
        setActionError(friendlyError(caught));
      }
    } finally {
      setVotingId(null);
    }
  }

  const signInHint = canVote
    ? "Tap a star to add or remove your vote. Rankings update instantly."
    : staffReadOnly
      ? "Read-only staff view: admins and moderators can view faculty rankings but cannot vote."
      : status === "authenticated"
        ? "Only verified @iub.edu.bd Google accounts can star-vote."
        : status === "signed_out"
          ? "Sign in with your verified @iub.edu.bd Google account to star-vote. Viewing the ranking is public."
          : status === "unauthorized"
            ? "Only verified @iub.edu.bd Google accounts can star-vote."
            : status === "loading"
              ? "Checking your sign-in status..."
              : "Sign-in is temporarily unavailable.";

  const voteDisabledBase =
    !configured ||
    showLocalDemo ||
    status === "loading" ||
    busy ||
    staffReadOnly;

  const filterLabel = FILTER_LABELS[filterMode];
  const myFilterDisabled = !studentContext.hasSnapshotCourses;
  const votedFilterDisabled = !canVote;

  return (
    <section className="card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
            <Star className="h-[18px] w-[18px]" />
          </span>
          <div>
            <p className="eyebrow">Student star votes</p>
            <h2 className="text-base font-semibold tracking-tight text-ink">
              Best faculty by course
            </h2>
          </div>
        </div>
        <span className="badge">{total} listed</span>
      </div>
      <p className="mt-2 text-[11px] leading-5 text-muted">
        Faculty are grouped by course and ordered by student star votes. The
        most-starred faculty appear at the top. This ranking is unofficial,
        based only on signed-in student votes; confirm official details with
        IUB sources.
      </p>
      <p className="mt-1 text-[11px] leading-5 text-muted">{signInHint}</p>

      {showLocalDemo && (
        <p
          role="status"
          className="card-soft mt-3 border border-[color-mix(in_srgb,var(--warning)_30%,transparent)] px-3 py-2.5 text-[11px] leading-5 text-ink-2"
        >
          Local demo only: the courses, faculty names, and star totals below
          are fictional examples. Voting is disabled; these are not real
          reviews.
        </p>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterOpen((open) => !open)}
          aria-expanded={filterOpen}
          aria-controls="faculty-filter-panel"
          className="btn btn-secondary h-9 px-3 text-xs"
        >
          <Filter className="h-3.5 w-3.5" /> Filter
          {filterMode !== "all" && (
            <span className="badge badge-brand px-1.5 py-0 text-[9px]">
              {filterLabel}
            </span>
          )}
        </button>
        <button
          type="button"
          onClick={handleReset}
          className="btn btn-secondary h-9 px-3 text-xs"
        >
          <RotateCcw className="h-3.5 w-3.5" /> Reset
        </button>
        {studentContext.hasSnapshotCourses && (
          <span className="text-[11px] text-muted">
            Courses from your saved IRAS snapshot (foundation, core, major,
            minor, etc.) are shown first.
          </span>
        )}
      </div>

      {filterOpen && (
        <div
          id="faculty-filter-panel"
          className="card-soft mt-2 flex flex-wrap items-center gap-2 p-2.5"
        >
          <span className="text-[11px] font-medium text-muted">Show:</span>
          {(Object.keys(FILTER_LABELS) as CourseFilter[]).map((mode) => {
            const disabled =
              (mode === "my" && myFilterDisabled) ||
              (mode === "voted" && votedFilterDisabled);
            return (
              <button
                key={mode}
                type="button"
                disabled={disabled}
                aria-pressed={filterMode === mode}
                onClick={() => {
                  setFilterMode(mode);
                  setFilterOpen(false);
                }}
                className={[
                  "focus-ring rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
                  filterMode === mode
                    ? "border-brand bg-brand-soft text-brand"
                    : "border-line bg-surface-2 text-ink-2 hover:border-brand/50",
                  "disabled:cursor-not-allowed disabled:opacity-50",
                ].join(" ")}
              >
                {FILTER_LABELS[mode]}
              </button>
            );
          })}
          {myFilterDisabled && (
            <span className="text-[10px] text-muted">
              Save an IRAS snapshot to filter your departmental courses.
            </span>
          )}
          {votedFilterDisabled && (
            <span className="text-[10px] text-muted">
              {staffReadOnly
                ? "Staff accounts cannot filter courses by votes."
                : "Sign in to filter courses you voted in."}
            </span>
          )}
        </div>
      )}

      <form
        onSubmit={handleSearch}
        className="mt-2 flex flex-col gap-2 sm:flex-row"
        role="search"
      >
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" />
          <input
            className="input h-9 pl-9 text-xs"
            value={queryInput}
            onChange={(event) => setQueryInput(event.target.value)}
            placeholder="Search faculty, course code, or course title"
            aria-label="Search faculty or course"
            maxLength={80}
          />
        </div>
        <button type="submit" className="btn btn-primary h-9 px-3 text-xs">
          <Search className="h-3.5 w-3.5" /> Search
        </button>
        {activeQuery && (
          <button
            type="button"
            onClick={handleClearSearch}
            className="btn btn-ghost h-9 px-3 text-xs"
          >
            <X className="h-3.5 w-3.5" /> Clear
          </button>
        )}
      </form>

      {backendDown && (
        <div className="mt-3">
          <BackendDownNotice
            onRetry={
              configured
                ? () => void loadRankings(0, activeQuery)
                : undefined
            }
          />
        </div>
      )}

      {actionError && (
        <div className="mt-3">
          <ErrorNote message={actionError} />
        </div>
      )}

      {loading && rows.length === 0 ? (
        <div className="mt-3">
          <LoadingRow label="Loading faculty ranking..." />
        </div>
      ) : groups.length === 0 ? (
        <div className="mt-3">
          {!backendDown && (
            <EmptyNote>
              {activeQuery
                ? `No published faculty match "${activeQuery}".`
                : "No published faculty entries yet. Ranked faculty appear here after official-source entries are added."}
            </EmptyNote>
          )}
        </div>
      ) : filterMode !== "all" && filteredGroups.length === 0 ? (
        <div className="mt-3">
          <EmptyNote>
            {filterMode === "my"
              ? "None of your saved IRAS courses match these results yet."
              : "You have not voted for any faculty in these results yet."}
          </EmptyNote>
        </div>
      ) : filterMode === "all" ? (
        <div className="mt-4 space-y-4">
          {myGroups.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                  My departmental courses
                </h3>
                <span className="badge badge-brand">
                  From your IRAS snapshot
                </span>
              </div>
              <p className="text-[10px] leading-4 text-muted">
                Includes all course groups (foundation, core, major, minor,
                elective, other). Shared courses match by normalized code or
                title.
              </p>
              {myGroups.map((group) => (
                <RankingGroupCard
                  key={group.key}
                  group={group}
                  myVotes={myVotes}
                  votingId={votingId}
                  voteDisabledBase={voteDisabledBase}
                  onVote={(facultyId) => void handleVote(facultyId)}
                />
              ))}
            </div>
          )}
          {otherGroups.length > 0 && (
            <div className="space-y-2">
              {myGroups.length > 0 && (
                <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
                  Other courses
                </h3>
              )}
              {otherGroups.map((group) => (
                <RankingGroupCard
                  key={group.key}
                  group={group}
                  myVotes={myVotes}
                  votingId={votingId}
                  voteDisabledBase={voteDisabledBase}
                  onVote={(facultyId) => void handleVote(facultyId)}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="mt-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">
            {filterMode === "my"
              ? "My departmental courses only"
              : "Courses you voted in"}
          </h3>
          {filteredGroups.map((group) => (
            <RankingGroupCard
              key={group.key}
              group={group}
              myVotes={myVotes}
              votingId={votingId}
              voteDisabledBase={voteDisabledBase}
              onVote={(facultyId) => void handleVote(facultyId)}
            />
          ))}
        </div>
      )}

      <div className="mt-4">
        <LoadMoreButton
          loaded={rows.length}
          total={total}
          loading={loading}
          onMore={() => void loadRankings(rows.length, activeQuery)}
        />
      </div>
    </section>
  );
}
