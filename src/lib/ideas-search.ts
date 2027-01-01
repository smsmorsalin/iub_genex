/**
 * Sanitize a moderator idea search query for use in a PostgREST `or` filter.
 * Removes filter syntax characters that could break or inject filter clauses
 * and limits the query length.
 */
export function sanitizeModeratorIdeaSearch(query: string): string {
  return query
    .trim()
    .replace(/[\\%*_,()]/g, " ")
    .replace(/\s+/g, " ")
    .slice(0, 80)
    .trim();
}

export function buildModeratorIdeasFilter(query: string): string | null {
  const needle = sanitizeModeratorIdeaSearch(query);
  if (!needle) return null;
  return [
    `title.ilike.%${needle}%`,
    `body.ilike.%${needle}%`,
    `author_display_name.ilike.%${needle}%`,
  ].join(",");
}
