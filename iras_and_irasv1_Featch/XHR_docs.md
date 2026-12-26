# IUB Course Planner: Technical Guide

For me, and for any AI assistant helping me build this project.
All sample values are made up. Notes come from browser DevTools observations (December 2026), not official documentation. APIs can change.

## 1. Goal
A web app where an IUB student picks courses and gets clash-free weekly routines. Planned later: backup sections, friend comparison, degree progress, calendar export, AI chat input.

Reference project: https://iub-course-planner.vercel.app/ (source code not seen).

## 2. Rules for the AI assistant
- Never ask for, store or log IRAS passwords, cookies or tokens.
- Never request another student's ID or data, even as a test.
- Do not collect family, guarantor, NID, address, income, payment or profile data. The planner does not need them.
- Use made-up data in code, tests, demos and Git.
- Do not send student IDs or grades to an AI API.
- Ask IUB's IT office before any live integration.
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

## 4. Endpoints seen (planner-relevant)
`{id}` is your own student ID. All are GET unless noted.

| Purpose | Path on `:8079` |
|---|---|
| Current semester settings (POST) | `/v1/commonsetting/UniversitySetting` |
| Offered sections (likely) | `/api/v1/registration/{id}/all-offer-courses` |
| Prerequisites | `/api/v1/registration/{id}/pre-requisite-courses` |
| Past and current courses | `/api/v1/registration/student-registered-courses/{id}/all` |
| Degree requirements | `/api/v1/registration/student-catelogue-requirment/{id}` |
| Credits by group | `/api/v1/administration/student-course-group-credit/{id}` |

- `all-offer-courses` took about 82 to 88 seconds. Save the result; do not call it repeatedly.
- `student-courses-sequence/{id}` returned an empty list.
- `catelogue` and `requirment` are spelled that way in the API.
- Do not rely on the `success` flag: some good responses have `success: false`. Check the HTTP status and the data.

Old system: `POST /WebServices/CommonWebServices.asmx/GetMajorCourseSequence` returned `{"d":"[]"}`, where `d` is JSON inside a string.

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
- Semesters: `"1"` Autumn, `"2"` Spring, `"3"` Summer.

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
- [ ] Make a fake course file
- [ ] Build course search and selection
- [ ] Show routines in a weekly grid
- [ ] Add day-off and earliest-time filters
- [ ] Add backup sections
- [ ] Ask IUB IT about permission for live data
