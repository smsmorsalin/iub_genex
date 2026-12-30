/**
 * Local direct-sync helpers for the optional IUB Genex Bridge extension.
 *
 * These values mirror the public IRAS web client config. The client-side AES
 * layer is obfuscation, not transport security; HTTPS/TLS is what protects the
 * request. Credentials and tokens must stay in extension memory only.
 */
export const IRAS_API_BASE = "https://iras.iub.edu.bd:8079";
export const IRAS_LOGIN_URL = `${IRAS_API_BASE}/v3/account/token`;
export const IRAS_PROFILE_URL = `${IRAS_API_BASE}/v2/persons/userprofile`;

const CLIENT_KEY = "rW7aT6RZoP3hjtz0";
const CLIENT_IV = "V3k6oMP7C8Jt3E4z";
const STUDENT_ID_RE = /^[A-Za-z0-9_-]{1,32}$/;

export function normalizeUsername(value) {
  return typeof value === "string" ? value.trim().slice(0, 100) : "";
}

/**
 * Turns an IRAS sign-in failure into an honest, non-sensitive message.
 * IRAS answers wrong credentials with HTTP 200 { message: "EPF" }, and
 * rejects requests that lack its expected browser Referer with HTTP 400.
 */
export function irasLoginFailureMessage(status, body) {
  const serverMessage =
    typeof body?.message === "string" ? body.message.trim().slice(0, 120) : "";
  if (status === 400 && /^invalid request$/i.test(serverMessage)) {
    return "IRAS rejected the sign-in request (HTTP 400 Invalid Request). If you just updated the extension, reload it in chrome://extensions and try again.";
  }
  if (serverMessage === "EPF") {
    return "IRAS says the Student ID and password combination is incorrect. Check both and try again.";
  }
  if (status < 200 || status >= 300) {
    return `IRAS sign-in failed (HTTP ${status}${serverMessage ? `: ${serverMessage}` : ""}).`;
  }
  return "IRAS sign-in did not return a session token. Try again; if it keeps failing, IRAS may have changed its sign-in response.";
}

export function extractAccessToken(body) {
  const row = Array.isArray(body?.data) ? body.data[0] : null;
  const token =
    typeof row?.access_token === "string" ? row.access_token : "";
  if (!token || token.length > 4096) return null;
  return token;
}

export function extractStudentId(body) {
  const data = Array.isArray(body?.data)
    ? body.data[0]
    : (body?.data ?? body);
  const raw =
    typeof data?.userId === "string" || typeof data?.userId === "number"
      ? String(data.userId).trim()
      : "";
  return STUDENT_ID_RE.test(raw) ? raw : null;
}

export function buildIrasEndpoints(studentId) {
  if (!STUDENT_ID_RE.test(studentId)) {
    throw new Error("Invalid IRAS student ID.");
  }
  const id = encodeURIComponent(studentId);
  return {
    offeredCourses: `${IRAS_API_BASE}/api/v1/registration/${id}/all-offer-courses`,
    registeredCourses: `${IRAS_API_BASE}/api/v1/registration/student-registered-courses/${id}/all`,
    catalogue: `${IRAS_API_BASE}/api/v1/registration/student-catelogue-requirment/${id}`,
    courseGroupCredits: `${IRAS_API_BASE}/api/v1/administration/student-course-group-credit/${id}`,
    prerequisites: `${IRAS_API_BASE}/api/v1/registration/${id}/pre-requisite-courses`,
    catalogFoundation: `${IRAS_API_BASE}/api/v1/common/catalouge-details/${id}/Foundation`,
    catalogMajor: `${IRAS_API_BASE}/api/v1/common/catalouge-details/${id}/Major`,
  };
}

export async function encryptIrasPassword(password) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(CLIENT_KEY),
    { name: "AES-CBC" },
    false,
    ["encrypt"],
  );
  const iv = encoder.encode(CLIENT_IV);
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-CBC", iv },
    key,
    encoder.encode(String(password)),
  );
  const bytes = new Uint8Array(encrypted);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}
