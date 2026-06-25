import { describe, expect, it } from "vitest";

import {
  aggregateSearchTermFile,
  allocateWeekToMonths,
  buildSearchResults,
  generateMonthRange,
  normalizeTerm,
  type SearchVolumeRow,
} from "./search-term-processing";

describe("search term processing", () => {
  it("normalizes terms with trim, whitespace collapse, and lowercase", () => {
    expect(normalizeTerm("  White   Dress  ")).toBe("white dress");
  });

  it("generates inclusive month ranges", () => {
    expect(generateMonthRange("2025-10", "2026-02")).toEqual([
      "2025-10",
      "2025-11",
      "2025-12",
      "2026-01",
      "2026-02",
    ]);
  });

  it("allocates same-month weeks to that month", () => {
    const monthlyVolumes: Record<string, number> = {};

    allocateWeekToMonths(monthlyVolumes, "2025-07-01", "2025-07-07", 700);

    expect(monthlyVolumes).toEqual({ "2025-07": 700 });
  });

  it("allocates cross-month weeks by inclusive day ratio using Math.round", () => {
    const monthlyVolumes: Record<string, number> = {};

    allocateWeekToMonths(monthlyVolumes, "2025-07-29", "2025-08-04", 700);

    expect(monthlyVolumes).toEqual({
      "2025-07": 300,
      "2025-08": 400,
    });
  });

  it("aggregates the example JSON shape", () => {
    const [term] = aggregateSearchTermFile({
      searchTerms: [
        {
          country: "US",
          searchTerm: "White Long Dress",
          trends: {
            weekSearch: [700],
            reportFromDate: ["2025-07-29"],
            reportToDate: ["2025-08-04"],
          },
        },
      ],
    });

    expect(term).toMatchObject({
      country: "US",
      searchTerm: "White Long Dress",
      searchTermNormalized: "white long dress",
      monthlyVolumes: {
        "2025-07": 300,
        "2025-08": 400,
      },
    });
  });
});

describe("search result building", () => {
  const rows: SearchVolumeRow[] = [
    row("white dress", "2025-05", 1000),
    row("white dress", "2025-06", 2000),
    row("white dress", "2025-07", 3000),
    row("white long dress", "2025-05", 9000),
    row("white long dress", "2025-06", 9000),
    row("white long dress", "2025-07", 9000),
    row("black dress", "2025-05", 5000),
    row("black dress", "2025-06", 5000),
  ];

  it("filters include roots with AND and excludes any matching root", () => {
    const result = buildSearchResults(rows, {
      country: "US",
      from: "2025-05",
      to: "2025-07",
      includeRoots: ["white", "dress"],
      excludeRoots: ["long"],
    });

    expect(result.rows.map((item) => item.searchTerm)).toEqual(["white dress"]);
    expect(result.rows[0].total).toBe(6000);
  });

  it("sorts by selected month totals when a range is present", () => {
    const result = buildSearchResults(rows, {
      country: "US",
      from: "2025-05",
      to: "2025-06",
    });

    expect(result.rows.map((item) => item.searchTerm)).toEqual([
      "white long dress",
      "black dress",
      "white dress",
    ]);
  });

  it("sorts alphabetically without a month range", () => {
    const result = buildSearchResults(rows, { country: "US" });

    expect(result.rows.map((item) => item.searchTerm)).toEqual([
      "black dress",
      "white dress",
      "white long dress",
    ]);
  });

  it("adds a summary row for all filtered results when include roots exist", () => {
    const result = buildSearchResults(rows, {
      country: "US",
      from: "2025-05",
      to: "2025-06",
      includeRoots: ["white"],
      pageSize: 20,
    });

    expect(result.summaryRow?.monthlyVolumes).toEqual({
      "2025-05": 10000,
      "2025-06": 11000,
    });
    expect(result.summaryRow?.total).toBe(21000);
  });

  it("paginates term rows with supported page sizes", () => {
    const result = buildSearchResults(rows, {
      country: "US",
      page: 2,
      pageSize: 20,
    });

    expect(result.page).toBe(2);
    expect(result.pageSize).toBe(20);
    expect(result.rows).toHaveLength(0);
    expect(result.total).toBe(3);
  });
});

function row(searchTerm: string, searchMonth: string, searchVolume: number) {
  return {
    country: "US",
    searchTerm,
    searchTermNormalized: normalizeTerm(searchTerm),
    searchMonth,
    searchVolume,
  };
}
