import { describe, expect, it } from "vitest";
import {
  advisorSchema,
  commentSchema,
  courseSchema,
  departmentSchema,
  displayNameSchema,
  facultySchema,
  feedbackSchema,
  firstIssue,
  ideaSchema,
  reportSchema,
  reviewSchema,
  temporaryPostCommentSchema,
  temporaryPostSchema,
} from "./community";

describe("community validation schemas", () => {
  it("trims and accepts a valid idea, rejecting too-short values", () => {
    const valid = ideaSchema.safeParse({
      title: "  Better library hours  ",
      body: "  Please consider extending library opening hours during exams.  ",
      category: "academic",
    });
    expect(valid.success).toBe(true);
    if (valid.success) {
      expect(valid.data.title).toBe("Better library hours");
      expect(valid.data.body).toContain("extending library");
    }
    expect(
      ideaSchema.safeParse({
        title: "Short",
        body: "This description is long enough to pass.",
        category: "general",
      }).success,
    ).toBe(false);
    expect(
      ideaSchema.safeParse({
        title: "Valid idea title",
        body: "This description is long enough to pass.",
        category: "not-a-category",
      }).success,
    ).toBe(false);
  });

  it("allows only @iub.edu.bd contact emails in temporary posts and comments", () => {
    const projectPost = {
      title: "Looking for project teammates",
      body: "I am looking for two students to build a data visualization project.",
      category: "project_mates",
    };
    expect(temporaryPostSchema.safeParse(projectPost).success).toBe(true);
    expect(
      temporaryPostSchema.safeParse({
        ...projectPost,
        body: "Email me at student@iub.edu.bd to join our group.",
      }).success,
    ).toBe(true);
    expect(
      temporaryPostSchema.safeParse({
        ...projectPost,
        body: "Contact me at other@example.com to join our group.",
      }).success,
    ).toBe(false);
    expect(
      temporaryPostSchema.safeParse({
        ...projectPost,
        body: "Call me at +1 (555) 123-4567 to join our group.",
      }).success,
    ).toBe(false);
    expect(
      temporaryPostSchema.safeParse({
        ...projectPost,
        body: "Visit https://example.invalid/project to join our group.",
      }).success,
    ).toBe(false);
    expect(
      temporaryPostSchema.safeParse({
        ...projectPost,
        category: "course_suggestion",
        body: "Please email suggestions to course@example.com for discussion.",
      }).success,
    ).toBe(false);
    expect(
      temporaryPostSchema.safeParse({
        ...projectPost,
        category: "course_suggestion",
        body: "Please email suggestions to student@iub.edu.bd for discussion.",
      }).success,
    ).toBe(true);
    expect(
      temporaryPostSchema.safeParse({
        ...projectPost,
        category: "faculty_review",
        body: "Reach me on Telegram to discuss this faculty review.",
      }).success,
    ).toBe(false);
    expect(
      temporaryPostCommentSchema.safeParse({
        body: "I can help with the project; message me on Telegram.",
      }).success,
    ).toBe(false);
    expect(
      temporaryPostCommentSchema.safeParse({
        body: "I can help with the project; email me at student@iub.edu.bd.",
      }).success,
    ).toBe(true);
    expect(
      temporaryPostCommentSchema.safeParse({
        body: "I can help with the project; email me at other@example.com.",
      }).success,
    ).toBe(false);
  });

  it("validates comments, display names, departments, and reports", () => {
    expect(commentSchema.safeParse({ body: "  Nice idea  " }).success).toBe(true);
    expect(commentSchema.safeParse({ body: "   " }).success).toBe(false);
    expect(displayNameSchema.safeParse({ displayName: " Demo Student " }).success).toBe(true);
    expect(displayNameSchema.safeParse({ displayName: "A" }).success).toBe(false);
    expect(departmentSchema.safeParse({ name: "Demo Dept", isActive: true }).success).toBe(true);
    expect(
      reportSchema.safeParse({
        targetType: "comment",
        targetId: "00000000-0000-0000-0000-000000000001",
        reason: "This comment is abusive.",
      }).success,
    ).toBe(true);
    expect(
      reportSchema.safeParse({
        targetType: "email",
        targetId: "x",
        reason: "Too short",
      }).success,
    ).toBe(false);
  });

  it("coerces review ratings and requires a linked review body", () => {
    const valid = reviewSchema.safeParse({
      facultyId: "f1",
      courseId: "c1",
      semester: "Spring 2026",
      rating: "4",
      reviewText: "The course was clear and well organized overall.",
    });
    expect(valid.success).toBe(true);
    if (valid.success) expect(valid.data.rating).toBe(4);
    expect(
      reviewSchema.safeParse({
        facultyId: "f1",
        courseId: "c1",
        semester: "Spring 2026",
        rating: 6,
        reviewText: "The course was clear and well organized overall.",
      }).success,
    ).toBe(false);
  });

  it("transforms optional feedback ratings to null or a number", () => {
    const blank = feedbackSchema.safeParse({
      category: "Bug report",
      subject: "Sync button",
      message: "The sync button label is confusing on mobile.",
      page: "Whole app",
      role: "Student",
      rating: "",
    });
    expect(blank.success).toBe(true);
    if (blank.success) expect(blank.data.rating).toBeNull();

    const rated = feedbackSchema.safeParse({
      category: "General feedback",
      subject: "Great app",
      message: "This app is useful for planning my semester.",
      page: "Dashboard",
      role: "Student",
      rating: "5",
    });
    expect(rated.success).toBe(true);
    if (rated.success) expect(rated.data.rating).toBe(5);
  });

  it("validates reference-manager fields, URLs, emails, and course codes", () => {
    const advisor = advisorSchema.safeParse({
      fullName: "Demo Advisor (fictional)",
      departmentId: "",
      designation: "Lecturer",
      email: "advisor@example.invalid",
      officeLocation: "Room 1",
      officeHours: "Mon 10:00",
      contactUrl: "https://example.invalid/advisor",
      sourceNote: "Fictional test row",
      status: "draft",
    });
    expect(advisor.success).toBe(true);
    expect(
      advisorSchema.safeParse({
        fullName: "Demo Advisor",
        departmentId: "not-a-uuid",
        designation: "",
        email: "not-an-email",
        officeLocation: "",
        officeHours: "",
        contactUrl: "javascript:alert(1)",
        sourceNote: "",
        status: "published",
      }).success,
    ).toBe(false);

    const faculty = facultySchema.safeParse({
      fullName: "Demo Faculty",
      departmentId: "",
      designation: "",
      profileUrl: "",
      status: "published",
    });
    expect(faculty.success).toBe(true);

    const course = courseSchema.safeParse({
      courseCode: "  demo101  ",
      courseTitle: "Demo Course",
      departmentId: "",
      isActive: true,
    });
    expect(course.success).toBe(true);
    if (course.success) expect(course.data.courseCode).toBe("DEMO101");
  });

  it("returns the first readable issue message", () => {
    const result = ideaSchema.safeParse({
      title: "Short",
      body: "x".repeat(20),
      category: "general",
    });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(firstIssue(result.error)).toContain("Title must be 8-160 characters.");
    }
  });
});
