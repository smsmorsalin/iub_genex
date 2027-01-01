export const ACCOUNT_CONTROL_ROUTES = [
  "/faculty",
  "/advisor",
  "/ideas",
  "/feedback",
  "/settings",
] as const;

function normalizePathname(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  const trimmed = pathname.replace(/\/+$/, "");
  return trimmed || "/";
}

/**
 * The header Gmail/login account control is shown only on community pages and
 * settings, not on local-first academic or operations pages.
 */
export function showAccountControlsOnPath(
  pathname: string | null | undefined,
): boolean {
  const current = normalizePathname(pathname);
  return ACCOUNT_CONTROL_ROUTES.some(
    (route) => current === route || current.startsWith(`${route}/`),
  );
}
