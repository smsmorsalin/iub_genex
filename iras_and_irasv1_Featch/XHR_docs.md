# IUB Course Planner: Technical Guide

For me, and for any AI assistant helping me build this project.
All sample values are made up. Notes come from browser DevTools observations (December 2026), not official documentation. APIs can change.

## 1. Goal
A web app where an IUB student picks courses and gets clash-free weekly routines. Planned later: backup sections, friend comparison, degree progress, calendar export, AI chat input.

Reference project: https://iub-course-planner.vercel.app/ (source code not seen).

## 2. Rules for the AI assistant
- The web app/server must never ask for, store, log, or proxy IRAS passwords, cookies, or tokens. The optional unofficial Bridge extension has a user-initiated local direct-sync path; it keeps credentials in extension memory and sends them only to IRAS. Written IUB permission has not been received.
- Never request another student's ID or data, even as a test.
- Do not collect family, guarantor, NID, address, income, payment or profile data. The planner does not need them.
- Use made-up data in code, tests, demos and Git.
- Do not send student IDs or grades to an AI API.
- Ask IUB's IT office for written authorization and a supported interface. Existing extension behavior is undocumented and unapproved; these notes do not authorize access.
- Do not guess unknown fields or endpoints. Say what is unknown.

## 3. How IRAS works
| System | Address | Style |
|---|---|---|
| Old | `iras.iub.edu.bd` | ASP.NET web services (`.asmx`) |
| New site | `irasv1.iub.edu.bd` | Single-page app (looks like Angular) |
| New API | `iras.iub.edu.bd:8079` | JSON over HTTPS |

The page loads in the browser, then JavaScript requests JSON from the API and draws it on screen.

**Fetch/XHR** are the two ways JavaScript makes those background requests. To see them:
1. Log in with your own account.
2. Press F12, open **Network**, select **Fetch/XHR**.
3. Open a page in IRAS and click a request.
4. **Headers** shows URL and method, **Payload** what was sent, **Response** what came back.

Unknown: how login works and which header or cookie authorizes requests. A separate website probably cannot call this API directly (login and browser cross-origin rules).

## 4. Endpoint observations (December 2026)

All JSON endpoints are on `https://iras.iub.edu.bd:8079`; the old `.asmx` service is on `https://iras.iub.edu.bd`.
`{id}` is the logged-in student's own ID. Requests are `GET` unless noted.

**Auth is unknown and not recorded here.** Requests are authenticated by the browser session, so a separate site probably cannot call these directly (login + cross-origin rules). Never copy `Cookie`, `Authorization`, tokens, or raw session logs into notes, code, or Git. Ask IUB IT before any live integration.

### 4.1 Planner and academic endpoints

| Purpose | Method | Path | Observed | Notes |
|---|---|---|---|---|
| Current semester settings | POST | `/v1/commonsetting/UniversitySetting` | 200, one settings row | No student ID in path. Dates, active semester, `semesterList` (shape in 5.1) |
| Offered sections | GET | `/api/v1/registration/{id}/all-offer-courses` | 200 after ~82–88 s | Very slow; save locally and never call repeatedly. List in `data.eligibleOfferCourses` |
| Registered courses (past + current) | GET | `/api/v1/registration/student-registered-courses/{id}/all` | 200 in ~0.6–1.0 s | Main grade/history source. Fields in section 5 |
| Prerequisites | GET | `/api/v1/registration/{id}/pre-requisite-courses` | 200 in ~0.1–0.2 s | Response body not shown in this capture; fields in section 5 |
| Degree requirements (catalogue) | GET | `/api/v1/registration/student-catelogue-requirment/{id}` | 200 in ~0.7–0.9 s, 10 rows | Contains advisor, aid flags, CGPA; keep only group/requirement fields |
| Credits by course group | GET | `/api/v1/administration/student-course-group-credit/{id}` | 200, 2 rows | CGPA, total earned, credits per group (shape in 5.1). Strip `studentId`, `cgpa` before storage if not needed |
| Course sequence | GET | `/api/v1/registration/student-courses-sequence/{id}` | 200, `{data: [], total: 0}` | Empty for this account; do not rely on it |
| IUB rules / feature flags | GET | `/api/v1/commonsetting/3/iras-rules` | 200, 21 rows | Codes seen: `REG01`–`REG13`, `MAN01`–`MAN03`, `MAN07`, `PRO01`, `PRO02`, `PR003`, `FIN01`. Seasonal config, values change |
| Advising status | GET | `/api/v1/advising/{id}/advising-status` | 200, `advisingStatus` code | `success: false` even though data is valid. Meaning of `"2"` unknown |
| Advising detail | GET | `/api/v1/advising/{id}/{advisorId}/SingleStudentAdvising` | 200, empty list here | Needs `advisorId` from catalogue row; shape unknown when non-empty |
| Noticeboard | GET | `/api/v1/landing/notichboard/{id}/student` | 200, object | Spelled `notichboard`. Returns major/school IDs and `notificationMessages` (empty here) |
| Profile fill-up status | GET | `/api/v1/student/{id}/profile-fillup-status` | 200, flags only | `personal`, `financial`, `physicalDis`, `familyFill`; `success: false` |
| Old major course sequence | POST | `https://iras.iub.edu.bd/WebServices/CommonWebServices.asmx/GetMajorCourseSequence` | 200, `{"d":"[]"}` | Payload `{StudentId: "<own-id>"}`; `d` is JSON inside a string. Empty here |

### 4.2 Faculty evaluation endpoints

| Purpose | Method | Path | Observed | Notes |
|---|---|---|---|---|
| Courses to evaluate | GET | `/api/v1/faculty-evaluation/load-course/{id}` | 200, 8 rows | `courseId`, `facultyId`, `coOfferCourseId`, `courseName`, `creditHour`, `regYear`, `regSemester`, `section`, `checkStatus`, `evaluationStatus` |
| Evaluation questionnaire | GET | `/api/v1/faculty-evaluation/questionaries/{id}` | 200, 15 questions | Criteria: Curriculum, Teaching Learning, Assessment, Overall, Comments and Suggestions. Spelled `questionaries` |

Useful only for a future "open your IRAS evaluation" reminder popup. Do not store questionnaire answers or evaluation results.

### 4.3 Sensitive or out-of-scope endpoints — do not store

These were observed in the same session, but their responses contain personal data that this project's rules forbid collecting. Do not copy real values into notes, code, tests, logs, screenshots, or Git. If a needed endpoint also returns these fields, drop them in a whitelist step.

| Path | What it contains | Action |
|---|---|---|
| `/v2/persons/userprofile` | Logged-in user profile (body not shown) | Out of scope |
| `/api/v2/profile/{id}/load-student-details` | Name, CGPA, credits, degree/major, school, parents' names, address, phone, email, DOB, blood group, NID/passport fields, admission date | Do not store |
| `/api/v1/student/student-family-info/{id}` | Parents'/grandparents' names, education, professions, family total income | Do not store |
| `/api/v1/student/{id}/financial-guarantor-info` | Guarantor NID, DOB, phone, address, occupation, income | Do not store |
| `/api/v1/payment/dosa/other-bill-types` | Payment bill types (parking, gym, swimming, workshops) | Out of scope |
| `/api/v1/student/{id}/profile-correction-message` | Returned `Not found` for this account | Unknown |
| `/api/v1/administration/student-registration-date/{id}` | 404 Not Found | Broken/missing; ignore |
| `/api/v1/graduation-service/application-status/{id}` | 500 Internal Server Error; frontend threw reading `.total` | Unreliable; ignore |

Documenting that an endpoint exists and what its fields are is fine; storing real identities, grades linked to a person, financial data, or family data is not.

### 4.4 Shared behavior and quirks

- **Do not trust `success`.** Many `200 OK` responses returned `success: false` (or `message: "Success"`) with valid `data`: advising-status, noticeboard, profile-fillup-status, student details, faculty status. Check HTTP status **and** that the expected `data` field/array exists; show explicit empty/error states.
- **Inconsistent envelopes.** Most are `{data: [...], total}` or `{data: {...}}`; offered courses nest inside `{data: {eligibleOfferCourses: [...]}}`; old `.asmx` wraps JSON in the string `d`. Always inspect `data` shape.
- **Noise in the browser console is not API contract:** 404 `student-registration-date`, 404 `ngsw-worker.js` (service worker registration failed), 404 `honey.png`, 500 graduation status, Angular `NG0901`, `(index):42` CSP meta warning. Ignore these; do not code around them.
- **Observed timings:** `all-offer-courses` 82.5–87.9 s (three captures); catalogue 0.69–0.90 s; registered courses 0.6–1.0 s; almost everything else 20–150 ms. Server-side logs were much shorter than total for the slow endpoint.
- **UI language:** the web app is Angular (`irasv1.iub.edu.bd`); API responses often carry `regYear`/`regSemester` and `facultyId` strings. Keep IDs as strings; credits/hours often arrive as floats (`3.0`, `1.0`).
- **Semester codes:** `"1"` Autumn, `"2"` Spring, `"3"` Summer; `semesterList` also includes titles and order (Spring, Summer, Autumn). Confirm against current official sources.
- **Grade `W`** in registered courses means withdrawn / not completed; treat as not earned. Some `success: false` responses still hold correct values, so never silently turn a valid response into "no data" just because of that flag.

## 5. Data shapes

### Offered sections
```json
{
  "data": {
    "eligibleOfferCourses": [
      {
        "courseId": "ABC101",
        "courseName": "Sample Course",
        "creditHour": 3.0,
        "section": 1.0,
        "capacity": 30.0,
        "enrolled": 0.0,
        "vacancy": 30.0,
        "timeSlot": "ST: 0800-0930",
        "facualtyName": "Sample Faculty",
        "regYear": "2027",
        "regSemester": "2"
      }
    ]
  },
  "success": true
}
```
- The list appears to be filtered for the logged-in student, so it is not the full university catalogue.
- It also carries `grade` and `gp`. Remove them.
- `timeString`, `sunTimeString` and similar are long 0/1 time masks. `timeSlot` is easier.
- Labs (`L`) and tutorials (`T`) are separate course IDs. Whether their section numbers must match the theory section is unknown.

### Registered courses
Fields: `courseId, section, regYear, regSemester, grade, classCount, attend, roomId, classTime`.
`classTime` looks like `"MW:09:40-11:10"` (different format from `timeSlot`). Grade `W` appears on courses that were taken again later, so treat it as not completed.

### Prerequisites
Fields: `courseId, preReqCourseId, courseName, groupId, grade, gradePoint`.
- `courseName` is the name of the **prerequisite**.
- `groupId` seems to mark separate requirements. Verify the AND/OR meaning before using it.

### Codes
- Days: A = Saturday, S = Sunday, M = Monday, T = Tuesday, W = Wednesday, R = Thursday (inferred).
- Semesters: `"1"` Autumn, `"2"` Spring, `"3"` Summer; `UniversitySetting.semesterList` also has `semesterTitle`, `semesterSLNO`, `activeYN`.

### Other observed shapes (sanitized placeholders only)

**Semester settings** (`POST /v1/commonsetting/UniversitySetting`; note API typos like `facutly`, `gradeSumission`):
```json
{
  "data": [{
    "regYear": "2027", "regSemester": "2",
    "facutlyEvalutionYear": "2026", "facutlyEvalutionSemester": "1",
    "gradeSumissionYear": "2026", "gradeSumissionSemester": "1",
    "attendanceYear": "2026", "attendanceSemester": "1",
    "applicationYear": "2027", "applicationSemester": "2",
    "preRegYear": "2025", "preRegSemester": "2",
    "reconsoledStatus": 0, "facultyEvaluationState": "0",
    "accessTime": "00:00:00", "isRegistrationRuning": 0,
    "semesterList": [
      {"semesterTypeId": "2", "semesterTitle": "Spring", "semesterSLNO": 1, "activeYN": 1},
      {"semesterTypeId": "3", "semesterTitle": "Summer", "semesterSLNO": 2, "activeYN": 1},
      {"semesterTypeId": "1", "semesterTitle": "Autumn", "semesterSLNO": 3, "activeYN": 1}
    ]
  }],
  "total": 1
}
```

**Credits by course group** (`student-course-group-credit/{id}`):
```json
{
  "data": [{
    "studentId": "<own-id>",
    "cgpa": "0.00",
    "totalCreditEarned": "0",
    "waivedCredit": "0",
    "courseGroupId": "02",
    "courseGroupName": "Core Courses",
    "groupCreditEarned": "0"
  }],
  "total": 1
}
```

**Catalogue requirement row** (`student-catelogue-requirment/{id}`; spelled `catelogue`, `requirment`, `creditAttemted`):
```json
{
  "data": [{
    "studentId": "<own-id>",
    "admissionCode": "<redacted>",
    "programId": "1",
    "advisorId": "0000",
    "advisorName": "Sample Advisor",
    "approvedFemaleAid": "0",
    "approvedFinAid": "0",
    "cgpa": "0.00",
    "concentrationId": "<catalog-id>",
    "countS": "0",
    "courseCatGroupName": "Sample Category",
    "courseCatId": "00000",
    "courseGroupId": "01",
    "courseGroupName": "Foundation Courses",
    "courseTypeId": "1",
    "courseTypeName": "Mandatory",
    "creditAttemted": "",
    "creditEarned": "0",
    "creditForGPA": "0",
    "doneCredit": "0",
    "firstMajorCatalog": "<catalog-id>",
    "maxRequirment": "9",
    "minRequirment": "9"
  }],
  "total": 1
}
```

**IUB rules / feature flags** (`commonsetting/3/iras-rules`):
```json
{
  "data": [{
    "id": 1, "masterId": 3, "code": "REG01",
    "value": 1, "description": "Sample rule description", "activeYn": 1
  }],
  "total": 21
}
```

**Advising status** (`advising/{id}/advising-status`):
```json
{"data": {"advisingStatus": "2"}, "message": "success", "success": false}
```

**Noticeboard** (`landing/notichboard/{id}/student`):
```json
{
  "data": {
    "studentId": "<own-id>", "studentName": "Sample Student",
    "majorId": "000", "major": "Sample Major",
    "programId": "1", "schoolId": "00",
    "notificationMessages": []
  },
  "message": "Success", "success": false
}
```

**Profile fill-up status** (`student/{id}/profile-fillup-status`):
```json
{"data": {"personal": 1, "financial": 1, "physicalDis": 1, "familyFill": 1}, "success": false}
```

**Faculty evaluation: courses** (`faculty-evaluation/load-course/{id}`):
```json
{
  "data": [{
    "courseId": "ABC100", "facultyId": "0000", "coOfferCourseId": "ABC100",
    "courseName": "Sample Course", "creditHour": 3.0,
    "regYear": "2026", "regSemester": "1", "section": 1.0,
    "checkStatus": false, "evaluationStatus": 1.0
  }],
  "total": 1
}
```

**Faculty evaluation: questionnaire** (`faculty-evaluation/questionaries/{id}`):
```json
{
  "data": [{
    "questionId": 1, "questionSlNo": 1, "criteriaId": 6, "criteriaName": "Curriculum",
    "questions": "Sample question?",
    "isCheckbox": false, "maxSelections": 1,
    "options": [{"value": 5, "answerId": 1, "label": "Sample option"}]
  }],
  "total": 1
}
```

## 6. Design
1. Student loads a course JSON file in the browser.
2. The app keeps only the fields it needs.
3. Student picks courses, including labs.
4. The app generates routines and shows them in a weekly grid.

No server or login is needed for version 1.

## 7. Core code
```js
function parseTime(slot) {
  const m = slot.match(/^([ASMTWR]+):\s*(\d\d):?(\d\d)-(\d\d):?(\d\d)$/);
  if (!m) return null;
  const [, days, h1, m1, h2, m2] = m;
  return { days: [...days], start: h1 * 60 + +m1, end: h2 * 60 + +m2 };
}

function cleanCourses(raw) {
  return raw.data.eligibleOfferCourses.map(c => ({
    id: c.courseId,
    name: c.courseName,
    section: c.section,
    credit: c.creditHour,
    time: c.timeSlot,
    faculty: c.facualtyName,
    seats: c.vacancy
  }));
}

function clashes(a, b) {
  const x = parseTime(a.time), y = parseTime(b.time);
  if (!x || !y) return false; // warn the user about unknown times
  return x.days.some(d => y.days.includes(d))
    && x.start < y.end && y.start < x.end;
}

function makeRoutines(courses, wantedIds, limit = 50) {
  const groups = wantedIds
    .map(id => courses.filter(c => c.id === id && c.seats > 0))
    .sort((a, b) => a.length - b.length);
  const results = [];

  function pick(i, chosen) {
    if (results.length >= limit) return;
    if (i === groups.length) {
      results.push(chosen);
      return;
    }
    for (const section of groups[i]) {
      if (!chosen.some(c => clashes(c, section))) {
        pick(i + 1, [...chosen, section]);
      }
    }
  }

  pick(0, []);
  return results;
}
```

## 8. AI feature (later)
The AI only turns a sentence into filters, for example `{"courses":["ABC101"],"earliestStart":"09:00","daysOff":["R"]}`. The code above builds the routines. Keep the API key in a server environment variable, never in frontend code. Validate the AI's output and limit requests.

## 9. Next steps
- [ ] Keep a strict field whitelist: keep only course/planning fields; drop names, IDs, contacts, family, financial, address, NID, payments, CGPA, and advisor personal details from stored data
- [ ] Make a fake course file
- [ ] Build course search and selection
- [ ] Show routines in a weekly grid
- [ ] Add day-off and earliest-time filters
- [ ] Add backup sections
- [ ] Ask IUB IT about permission for live data
