# IUB Genex: Future Implementation

By S. M. S. Morsalin. Build these only after the core works and students use it.

## Next
- What-if planner: "What grades do I need to reach CGPA X?"
- Graduation roadmap, semester by semester
- Calendar export (.ics) for classes and exams
- Installable phone app (PWA) with offline routine
- Deadline reminders by push notification
- Bangla and English switch

## Community
- Study group and project partner finder (opt-in)
- Course resource shelf: own notes and links, no copyrighted books or leaked questions
- Club and event board
- Lost and found
- Book exchange

## Campus life
- Free classroom finder (needs complete room schedule data)
- Shared-free-time finder for friends
- Shuttle and cafeteria information from verified sources

## Smarter
- Workload warning for a heavy course mix
- Seat alerts (needs IUB permission)
- Assistant that answers from official IUB documents and links the source

## Needs IUB cooperation
- Official read-only data access
- Official sign-in
- Sending top-voted ideas to the university

## Course and program insights (needs opt-in data and IUB approval)
Goal: help students pick courses and help IUB see where students struggle. Use only
opt-in self-reported data at first; official data only with written permission and a
supported interface.

Possible aggregate measures (calculated by deterministic code, never AI):
- Grade distribution and average grade point per course, section, semester and faculty.
- DFW rate (D, F and W) per course and section.
- Withdrawal rate: W count / total attempts per course.
- Retake rate: repeated course codes / students, plus average grade gain after a retake.
- Bottleneck courses: high-fail courses that block the most later courses via prerequisites.
- Trend over semesters and comparison across sections of the same course.

Rules before building:
- Opt-in only; show students exactly what is shared and let them delete it.
- Aggregate only: no names, student IDs, emails or individual rows in reports.
- Suppress small groups (for example, fewer than 10 attempts) so no student can be inferred.
- Do not publish individual faculty rankings or assign blame; show course-level needs first,
  allow faculty correction/reply, and note that self-reported data is biased and unofficial.
- Get IUB review before showing any report to faculty or authority; label it unofficial and
  show sources, sample size and last-updated date.
- Students also see a public "course difficulty" view from the same aggregates, with sample sizes.
