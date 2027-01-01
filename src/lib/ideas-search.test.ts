import { describe, expect, it } from "vitest";
import {
  buildModeratorIdeasFilter,
  sanitizeModeratorIdeaSearch,
} from "./ideas-search";

describe("moderator ideas search filters", () => {
  it("builds case-insensitive filters across title, body, and author", () => {
    expect(buildModeratorIdeasFilter("  campus wifi ")).toBe(
      "title.ilike.%campus wifi%,body.ilike.%campus wifi%,author_display_name.ilike.%campus wifi%",
    );
  });

  it("returns null for blank queries", () => {
    expect(buildModeratorIdeasFilter("")).toBeNull();
    expect(buildModeratorIdeasFilter("   ")).toBeNull();
    expect(sanitizeModeratorIdeaSearch("  ")).toBe("");
  });

  it("strips PostgREST filter syntax and clamps length", () => {
    expect(sanitizeModeratorIdeaSearch("wifi,title.eq.admin( )*%_\\")).toBe(
      "wifi title.eq.admin",
    );
    expect(sanitizeModeratorIdeaSearch("a".repeat(200))).toHaveLength(80);
    const filter = buildModeratorIdeasFilter("wifi,or(id.eq.1)");
    expect(filter).toBe(
      "title.ilike.%wifi or id.eq.1%,body.ilike.%wifi or id.eq.1%,author_display_name.ilike.%wifi or id.eq.1%",
    );
  });
});
