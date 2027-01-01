/**
 * Keep sign-in and account controls available throughout the app, including
 * local-first routes and the admin/moderator operations areas.
 */
export function showAccountControlsOnPath(
  pathname: string | null | undefined,
): boolean {
  return typeof pathname === "string";
}
