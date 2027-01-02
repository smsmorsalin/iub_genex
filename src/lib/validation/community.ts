import { z } from "zod";

const trimmed = (min: number, max: number, message: string) =>
  z.string().trim().min(min, message).max(max, message);

export const IDEA_CATEGORIES = [
  "general",
  "academic",
  "campus",
  "facilities",
  "administration",
  "technology",
  "wellbeing",
  "other",
] as const;

export const ideaSchema = z.object({
  title: trimmed(8, 160, "Title must be 8-160 characters."),
  body: trimmed(20, 10000, "Description must be 20-10000 characters."),
  category: z.enum(IDEA_CATEGORIES),
});
export type IdeaInput = z.infer<typeof ideaSchema>;

const emailAddressPattern = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const iubEmailPattern = /^[a-z0-9._%+-]+@iub\.edu\.bd$/i;
const otherContactInfoPattern =
  /(?:https?:\/\/|www\.|(?:\+?\d[\d ().-]{7,}\d)|@[a-z0-9_][a-z0-9_.]{1,}|whatsapp|telegram|signal|wechat|facebook|instagram|discord|snapchat)/i;

export function hasTemporaryPostContactInfo(text: string): boolean {
  const emails = text.match(emailAddressPattern) ?? [];
  if (emails.some((email) => !iubEmailPattern.test(email))) {
    return true;
  }
  const withoutEmails = text.replace(emailAddressPattern, " ");
  return otherContactInfoPattern.test(withoutEmails);
}

// Backwards-compatible alias for earlier imports.
export const hasProjectMateContactInfo = hasTemporaryPostContactInfo;

export const temporaryPostSchema = z
  .object({
    title: trimmed(8, 160, "Title must be 8-160 characters."),
    body: trimmed(20, 10000, "Description must be 20-10000 characters."),
    category: z.enum(["project_mates", "faculty_review", "course_suggestion"]),
  })
  .superRefine((post, context) => {
    if (hasTemporaryPostContactInfo(`${post.title}\n${post.body}`)) {
      context.addIssue({
        code: "custom",
        path: ["body"],
        message:
          "Temporary posts may only include an @iub.edu.bd email as contact info. Other emails, phone numbers, links, or contact handles are not allowed.",
      });
    }
  });
export type TemporaryPostInput = z.infer<typeof temporaryPostSchema>;

export const temporaryPostCommentSchema = z
  .object({
    body: trimmed(1, 3000, "Comment must be 1-3000 characters."),
  })
  .superRefine((comment, context) => {
    if (hasTemporaryPostContactInfo(comment.body)) {
      context.addIssue({
        code: "custom",
        path: ["body"],
        message:
          "Temporary post comments may only include an @iub.edu.bd email as contact info. Other emails, phone numbers, links, or contact handles are not allowed.",
      });
    }
  });

export const commentSchema = z.object({
  body: trimmed(1, 3000, "Comment must be 1-3000 characters."),
});
export type CommentInput = z.infer<typeof commentSchema>;

export const reviewSchema = z.object({
  facultyId: trimmed(1, 64, "Pick a faculty member."),
  courseId: trimmed(1, 64, "Pick a course."),
  semester: trimmed(3, 30, "Semester must be 3-30 characters."),
  rating: z.coerce
    .number()
    .int("Rating must be a whole number.")
    .min(1, "Pick a rating from 1 to 5.")
    .max(5, "Pick a rating from 1 to 5."),
  reviewText: trimmed(20, 5000, "Review must be 20-5000 characters."),
});
export type ReviewInput = z.infer<typeof reviewSchema>;

export const COMMUNITY_FEEDBACK_CATEGORIES = [
  "General feedback",
  "Bug report",
  "Feature idea",
  "Content correction",
] as const;

export const COMMUNITY_FEEDBACK_PAGES = [
  "Whole app",
  "Dashboard",
  "CGPA",
  "Grades",
  "Routine",
  "Attendance",
  "Advice",
  "Settings",
  "Faculty",
  "Advisor",
  "Ideas",
  "Other",
] as const;

export const COMMUNITY_FEEDBACK_ROLES = [
  "Student",
  "Faculty",
  "Other",
] as const;

export const feedbackSchema = z.object({
  category: z.enum(COMMUNITY_FEEDBACK_CATEGORIES),
  subject: trimmed(3, 160, "Subject must be 3-160 characters."),
  message: trimmed(10, 1000, "Message must be 10-1000 characters."),
  page: z.enum(COMMUNITY_FEEDBACK_PAGES),
  role: z.enum(COMMUNITY_FEEDBACK_ROLES),
  rating: z
    .union([z.literal(""), z.coerce.number().int().min(1).max(5)])
    .transform((value) => (value === "" ? null : Number(value))),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

export const reportSchema = z.object({
  targetType: z.enum(["idea", "comment", "review", "advisor", "faculty"]),
  targetId: trimmed(1, 64, "Invalid report target."),
  reason: trimmed(5, 1000, "Reason must be 5-1000 characters."),
});
export type ReportInput = z.infer<typeof reportSchema>;

export const displayNameSchema = z.object({
  displayName: trimmed(2, 80, "Display name must be 2-80 characters."),
});

export const departmentSchema = z.object({
  name: trimmed(2, 120, "Department name must be 2-120 characters."),
  isActive: z.boolean(),
});
export type DepartmentInput = z.infer<typeof departmentSchema>;

const optionalText = (max: number) =>
  z.string().trim().max(max, `Keep this under ${max} characters.`);

const optionalEmail = z
  .string()
  .trim()
  .max(254, "Email is too long.")
  .refine(
    (value) => value === "" || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    "Enter a valid email address or leave it blank.",
  );

const optionalHttpUrl = z
  .string()
  .trim()
  .max(500, "URL is too long.")
  .refine(
    (value) => value === "" || /^https?:\/\/\S+$/i.test(value),
    "Enter an http(s) URL or leave it blank.",
  );

const optionalUuid = z
  .string()
  .trim()
  .max(64, "Invalid selection.")
  .refine(
    (value) =>
      value === "" ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        value,
      ),
    "Invalid selection.",
  );

export const advisorSchema = z.object({
  fullName: trimmed(2, 160, "Name must be 2-160 characters."),
  departmentId: optionalUuid,
  designation: optionalText(160),
  email: optionalEmail,
  officeLocation: optionalText(200),
  officeHours: optionalText(300),
  contactUrl: optionalHttpUrl,
  sourceNote: optionalText(500),
  status: z.enum(["draft", "published", "archived"]),
});
export type AdvisorInput = z.infer<typeof advisorSchema>;

export const facultySchema = z.object({
  fullName: trimmed(2, 160, "Name must be 2-160 characters."),
  departmentId: optionalUuid,
  designation: optionalText(160),
  profileUrl: optionalHttpUrl,
  status: z.enum(["draft", "published", "archived"]),
});
export type FacultyInput = z.infer<typeof facultySchema>;

export const courseSchema = z.object({
  courseCode: z
    .string()
    .trim()
    .min(2, "Course code must be 2-30 characters.")
    .max(30, "Course code must be 2-30 characters.")
    .transform((value) => value.toUpperCase()),
  courseTitle: trimmed(2, 200, "Course title must be 2-200 characters."),
  departmentId: optionalUuid,
  isActive: z.boolean(),
});
export type CourseInput = z.infer<typeof courseSchema>;

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check the highlighted fields.";
}
