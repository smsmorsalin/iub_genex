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
