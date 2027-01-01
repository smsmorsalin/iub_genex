# IUB Genex: Build Guide and Workflow

**Creator:** S. M. S. Morsalin
**Goal:** make IUB students' life easier.
**Tagline:** Your next step, made easier.
**Status:** plan. Unofficial student project, not affiliated with IUB. Check that the name, domain (`iubgenex`) and handles are free.

---

## Part A. Rules (give these to every AI you use)
1. The web app and its server must never ask for, store, or proxy IRAS passwords, cookies, or tokens. The optional unofficial Bridge extension accepts the user's own credentials for one local direct-sync request; they must remain memory-only and go only to IRAS. IUB permission has not been received.
2. Never fetch another student's data.
3. Do not collect NID, family, address, income or payment data.
4. Use made-up data in code, tests and Git.
5. Academic calculations are done by code, never by the AI model.
6. Every AI feature must work, in a simpler form, when AI is unavailable.
7. Do not invent IUB rules, endpoints or faculty information. Say "unknown".
8. Keep API keys on the server.
9. Keep user-written content respectful. Idea posts and comments pass deterministic screening: clean submissions publish automatically and flagged ones wait for human moderation. The screen does not edit content and is not AI/ML; faculty reviews and feedback retain their review workflow. Advice notes are local to the browser and are not processed by this screen.

## Part B. Features

### Login and data
- Sign in with Google, limited to IUB student email (confirm the domain). This is IUB Genex's own login, not IRAS.
- Data input: manual entry and user-initiated local direct sync through the unofficial Bridge extension. Snapshots transfer automatically to the app; there is no JSON file import. IUB permission has not been received, so the integration remains at the user's risk and must not be described as approved.
- Student can delete all their data.

### Screens (left sidebar; bottom bar or drawer on phones)
| Screen | Contents |
|---|---|
| Home | Summary, reminders, popups |
| My Grades | All grades grouped: Foundation, Core, Major, Minor, Elective, Other |
| Advice | Retake and next-semester suggestions |
| Routine | Clash-free routine builder |
| CGPA | Calculator with or without previous record |
| Attendance | Per course, PDF report |
| Faculty | Ratings, tags, discussion |
| Advisor | Advisor details with source link |
| Ideas | Improve IUB: post, vote, comment |
| Settings | Dark/light/system theme, data delete |

### Routine builder
- Student sets priority order by dragging: faculty, timing, section, days off, short gaps.
- Sort by the first priority, then the next to break ties.
- Suggest a backup section for each choice.
- Include labs and tutorials. Show a warning for unknown times.

### Advice (rules engine)
Inputs: completed courses and grades, CGPA, credits, major, minor, degree requirements, prerequisites, offered sections, scholarship type.

IUB policy from Spring 2026 (source: iub.ac.bd "Important Academic Policy Updates"; recheck each semester):
- Latest grade of a retaken course counts.
- Improvement retake: within 4 semesters, at most 2 retakes.
- F, or below a required prerequisite grade: retake in the immediate next semester.
- A course may be taken up to 4 times including retakes and withdrawals.
- Withdrawal: at most 2 per course.
- Minimum 60% attendance to sit for the final.

Order of suggestions:
1. Mandatory retakes.
2. Required courses whose prerequisites are met and which unlock the most later courses.
3. Improvement retakes, ranked by gain = (4.00 - old grade point) x course credits / CGPA credits. This is the maximum gain, assuming an A.

Scholarship: do not hard-code rules. An admin enters them from an official IUB source, with link and date. If missing, say so.

Always show the reason for each suggestion and "confirm with your advisor".

Advice text (notes, questions, or other free text) is local to the student's browser and is not processed by the community moderation screen.

### CGPA calculator
Grade points: A 4.0, A- 3.7, B+ 3.3, B 3.0, B- 2.7, C+ 2.3, C 2.0, C- 1.7, D+ 1.3, D 1.0, F 0. Verify against the current IUB Green Book.

```js
const GP = { A:4, "A-":3.7, "B+":3.3, B:3, "B-":2.7,
  "C+":2.3, C:2, "C-":1.7, "D+":1.3, D:1, F:0 };

// prev = { cgpa, credits }  credits counted in CGPA, including F
// rows = [{ grade, credits, oldGrade? }]  oldGrade marks a retake
function cgpa(rows, prev = { cgpa: 0, credits: 0 }) {
  let points = prev.cgpa * prev.credits;
  let credits = prev.credits;
  for (const r of rows) {
    if (!(r.grade in GP)) continue;       // W, I: ignored
    if (r.oldGrade in GP) points -= GP[r.oldGrade] * r.credits;
    else credits += r.credits;
    points += GP[r.grade] * r.credits;
  }
  return credits ? points / credits : 0;
}
```
- "Load this semester" fills in current courses from the student's imported data.
- A course is a retake if the same course code has an earlier letter grade (W does not count).
- A rounded previous CGPA can shift the result slightly. Full course history is more exact.

### Attendance
- Student marks present/absent per class, or imports counts.
- Show percentage, warning near 60%, and classes that can still be missed (needs total planned classes).
- PDF report labelled "Self-recorded, unofficial".

### Faculty reviews and discussion
- One review per student, per course, per faculty. Posts appear anonymous to others, but are linked to an account for moderation.
- Structured ratings: clarity, fairness, workload, grading ease, helpfulness.
- Show tags such as "easy-going" or "explains well" only after at least 5 reviews, with the review count.
- Block insults, personal matters and unproven accusations. Add report button, moderator queue and a way for faculty to reply or request correction.
- Reviews should follow the community rules. They retain the existing human-review workflow; automated screening may flag content but does not rewrite it.
- "Has taken this course" is self-declared unless verified by import.

### Advisor
Store name, designation, department, email, office from iub.ac.bd with source link and "last checked" date. Admin updates it. Show "not found" instead of guessing.

### Popups
- **Important:** faculty evaluation, registration, deadlines. Admin sets the dates. Button opens https://irasv1.iub.edu.bd for the student to complete it there.
- **Poke:** a current campus topic or meme.
- Important shows first. Each is dismissible and shown at most once a day.

### Facebook group topics
Do **not** scrape Facebook groups: its terms restrict automated collection, and posts contain other people's data. Instead:
1. Students submit topics in IUB Genex.
2. A moderator approves them.
3. If none, show a default meme from `/public/memes` (supplied by Morsalin, with permission to use).

### Ideas board
Post, one vote per student, comments, sort by votes (also "new"), statuses: open, possible, planned, done, not possible. Moderated.
- **Bad words are forbidden** in idea titles, posts, comments and any other user-written text.
- Clear posts and comments are published after deterministic screening; flagged submissions wait in the moderator queue.
- This is a basic rule-based first pass, not an AI/ML safety system, and it does not mask or rewrite content.

### IUBNest features to match
Only these could be confirmed from its public description: class routine, events, calendar sync, faculty connect. Log in and list any others yourself. Build your own design; do not copy its code or assets.

## Part C. Architecture

**Suggested stack:** Next.js, TypeScript, Tailwind CSS, Supabase (login, Postgres, row-level security), Vercel or Cloudflare Pages. Check current free limits and terms.

```
Browser -> Next.js pages -> rules engine (grades, routine, advice)
                         -> Supabase (user data, reviews, ideas)
                         -> /api/ai -> LLM 1 -> LLM 2 -> template text
```

**AI is used only to:** explain advice, turn a chat sentence into routine filters, summarise reviews, flag posts for a moderator.

| AI job | Backup |
|---|---|
| Explain advice | Fixed sentence templates |
| Chat to filters | Filter buttons |
| Review summary | Average ratings and top tags |
| Moderation | Deterministic screening automatically publishes unflagged ideas/comments; flagged content goes to the human queue, with reports and audit logs |

Use a timeout, check that the reply is valid, try the second provider, then the backup. Cache summaries. Limit requests per user. Send no name, ID or grades.

**Tables**
| Table | Main fields |
|---|---|
| profiles | user_id, major, minor, scholarship, theme |
| enrollments | user_id, course, semester, grade, attendance |
| courses | code, title, credits, group, prerequisites |
| sections | course, section, time, faculty, seats, semester |
| faculty, advisors | name, department, source_url, checked_at |
| reviews, posts, comments, votes | author, target, text, status |
| events, notices | title, type, start, end, link |

Row-level security: students read and write only their own private rows. Public posts are readable; only the author or a moderator changes them.

**UI:** mobile first, clear cards and tables, skeleton loading, keyboard friendly, good contrast in both themes. Footer: "Created by S. M. S. Morsalin. Unofficial, not affiliated with IUB." Do not use the IUB logo.

## Part D. Workflow: you and a free LLM

**Each session**
1. Start a new chat.
2. Paste Part A, plus only the section needed.
3. Paste the files it must change.
4. Ask for one small task.
5. Run it, test it, paste back exact errors.
6. When it works, commit to Git and tick it off.

**Prompt template**
```
Project: IUB Genex (IUB student helper). Rules: [Part A]
Section: [paste]
Current files: [paste]
Task: [one task]
Done when: [check]
First list the files you will change. Then give complete code for them.
Do not add other features. Say what you are unsure about.
```

**Steps**
| # | Task | Done when | Your job |
|---|---|---|---|
| 1 | Project setup, sidebar, themes | Works on phone and laptop | Create GitHub and hosting accounts |
| 2 | CGPA calculator | Tests below pass | Compare with a hand calculation |
| 3 | Fake data, My Grades | Grouped correctly | Check course groups |
| 4 | Routine builder | No clashes in results | Test odd time slots |
| 5 | Attendance and PDF | PDF downloads | Check the percentage |
| 6 | Login and database | User A cannot read B's data | Test with two accounts |
| 7 | Advice engine | Every suggestion has a reason | Check against IUB policy, ask advisor |
| 8 | Advisor, events, popups | Dates and sources show | Collect official data |
| 9 | Reviews and ideas board | Report and moderation work | Write community rules |
| 10 | AI layer | Works with API key removed | Choose two providers |
| 11 | Privacy page, data delete, testing | Checklist complete | Ask 5 to 10 students to try |

**CGPA tests**
- A (3 cr) + B (3 cr) = 3.50
- Previous 3.00 over 30 cr, retake C to A (3 cr) = 3.20
- Previous 3.00 over 30 cr, new A (3 cr) = 3.09

**Before launch**
- [ ] No passwords, tokens or real data in Git
- [ ] Data delete works
- [ ] Unofficial notice and privacy page shown
- [ ] AI failure tested
- [ ] IUB permission for any IRAS integration
