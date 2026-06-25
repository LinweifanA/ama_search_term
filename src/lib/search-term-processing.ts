export type RawSearchTerm = {
  country?: string;
  searchTerm?: string;
  trends?: {
    weekSearch?: number[];
    reportFromDate?: string[];
    reportToDate?: string[];
  };
};

export type RawSearchTermFile = {
  searchTerms?: RawSearchTerm[];
};

export type MonthlyTerm = {
  country: string;
  searchTerm: string;
  searchTermNormalized: string;
  monthlyVolumes: Record<string, number>;
};

export type SearchVolumeRow = {
  country: string;
  searchTerm: string;
  searchTermNormalized: string;
  searchMonth: string;
  searchVolume: number;
};

export type SearchResultRow = {
  searchTerm: string;
  monthlyVolumes: Record<string, number>;
  total: number;
};

export type SearchResults = {
  months: string[];
  rows: SearchResultRow[];
  total: number;
  page: number;
  pageSize: number;
  summaryRow: SearchResultRow | null;
};

export type BuildSearchParams = {
  country?: string;
  from?: string;
  to?: string;
  includeRoots?: string[];
  excludeRoots?: string[];
  page?: number;
  pageSize?: number;
};

const DEFAULT_COUNTRY = "US";
const VALID_PAGE_SIZES = new Set([20, 50, 100]);

export function normalizeTerm(value: string) {
  return value.trim().replace(/\s+/g, " ").toLowerCase();
}

export function normalizeRoot(value: string) {
  return normalizeTerm(value);
}

export function isValidMonth(value: string) {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(value);
}

export function getMonthKey(date: Date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(
    2,
    "0",
  )}`;
}

export function generateMonthRange(from: string, to: string) {
  if (!isValidMonth(from) || !isValidMonth(to) || from > to) {
    return [];
  }

  const [fromYear, fromMonth] = from.split("-").map(Number);
  const [toYear, toMonth] = to.split("-").map(Number);
  const current = new Date(Date.UTC(fromYear, fromMonth - 1, 1));
  const end = new Date(Date.UTC(toYear, toMonth - 1, 1));
  const months: string[] = [];

  while (current <= end) {
    months.push(getMonthKey(current));
    current.setUTCMonth(current.getUTCMonth() + 1);
  }

  return months;
}

export function aggregateSearchTermFile(data: RawSearchTermFile): MonthlyTerm[] {
  if (!Array.isArray(data.searchTerms)) {
    throw new Error("Invalid JSON: searchTerms must be an array.");
  }

  return data.searchTerms.flatMap((item) => {
    const searchTerm = item.searchTerm?.trim();
    if (!searchTerm) {
      return [];
    }

    const country = item.country?.trim() || DEFAULT_COUNTRY;
    const normalized = normalizeTerm(searchTerm);
    const trends = item.trends;
    const weekSearches = trends?.weekSearch;
    const fromDates = trends?.reportFromDate;
    const toDates = trends?.reportToDate;

    if (!weekSearches || !fromDates || !toDates) {
      return [];
    }

    const monthlyVolumes: Record<string, number> = {};
    const length = Math.min(weekSearches.length, fromDates.length, toDates.length);

    for (let index = 0; index < length; index += 1) {
      allocateWeekToMonths(
        monthlyVolumes,
        fromDates[index],
        toDates[index],
        Number(weekSearches[index]) || 0,
      );
    }

    return [
      {
        country,
        searchTerm,
        searchTermNormalized: normalized,
        monthlyVolumes,
      },
    ];
  });
}

export function allocateWeekToMonths(
  monthlyVolumes: Record<string, number>,
  fromDate: string,
  toDate: string,
  weekSearch: number,
) {
  const fromDateObj = parseUtcDate(fromDate);
  const toDateObj = parseUtcDate(toDate);

  if (!fromDateObj || !toDateObj || fromDateObj > toDateObj) {
    return;
  }

  const fromMonth = getMonthKey(fromDateObj);
  const toMonth = getMonthKey(toDateObj);

  if (fromMonth === toMonth) {
    monthlyVolumes[fromMonth] = (monthlyVolumes[fromMonth] ?? 0) + weekSearch;
    return;
  }

  const monthDays: Record<string, number> = {};
  const currentDate = new Date(fromDateObj);

  while (currentDate <= toDateObj) {
    const currentMonth = getMonthKey(currentDate);
    monthDays[currentMonth] = (monthDays[currentMonth] ?? 0) + 1;
    currentDate.setUTCDate(currentDate.getUTCDate() + 1);
  }

  const totalDays = Object.values(monthDays).reduce((sum, days) => sum + days, 0);

  for (const [month, days] of Object.entries(monthDays)) {
    const allocatedSearch = Math.round(weekSearch * (days / totalDays));
    monthlyVolumes[month] = (monthlyVolumes[month] ?? 0) + allocatedSearch;
  }
}

export function buildSearchResults(
  rows: SearchVolumeRow[],
  params: BuildSearchParams,
): SearchResults {
  const page = Math.max(1, params.page ?? 1);
  const pageSize = VALID_PAGE_SIZES.has(params.pageSize ?? 20)
    ? (params.pageSize ?? 20)
    : 20;
  const includeRoots = normalizeRoots(params.includeRoots);
  const excludeRoots = normalizeRoots(params.excludeRoots);
  const hasMonthRange =
    Boolean(params.from && params.to) &&
    isValidMonth(params.from ?? "") &&
    isValidMonth(params.to ?? "") &&
    (params.from ?? "") <= (params.to ?? "");
  const rangeMonths = hasMonthRange
    ? generateMonthRange(params.from as string, params.to as string)
    : [];

  const grouped = new Map<string, SearchResultRow>();

  for (const row of rows) {
    if (params.country && row.country !== params.country) {
      continue;
    }

    if (hasMonthRange && !rangeMonths.includes(row.searchMonth)) {
      continue;
    }

    const normalized = row.searchTermNormalized || normalizeTerm(row.searchTerm);
    const existing =
      grouped.get(normalized) ??
      ({
        searchTerm: row.searchTerm,
        monthlyVolumes: {},
        total: 0,
      } satisfies SearchResultRow);

    existing.monthlyVolumes[row.searchMonth] =
      (existing.monthlyVolumes[row.searchMonth] ?? 0) + row.searchVolume;
    grouped.set(normalized, existing);
  }

  let filteredRows = [...grouped.entries()]
    .filter(([normalized]) => includeRoots.every((root) => normalized.includes(root)))
    .filter(
      ([normalized]) => !excludeRoots.some((root) => normalized.includes(root)),
    )
    .map(([, row]) => row);

  const months = hasMonthRange
    ? rangeMonths
    : [
        ...new Set(
          filteredRows.flatMap((row) => Object.keys(row.monthlyVolumes)),
        ),
      ].sort();

  filteredRows = filteredRows.map((row) => ({
    ...row,
    total: months.reduce(
      (sum, month) => sum + (row.monthlyVolumes[month] ?? 0),
      0,
    ),
  }));

  if (hasMonthRange) {
    filteredRows.sort(
      (a, b) =>
        b.total - a.total ||
        a.searchTerm.localeCompare(b.searchTerm, "en", { sensitivity: "base" }),
    );
  } else {
    filteredRows.sort((a, b) =>
      a.searchTerm.localeCompare(b.searchTerm, "en", { sensitivity: "base" }),
    );
  }

  const summaryRow =
    includeRoots.length > 0
      ? {
          searchTerm: "汇总",
          monthlyVolumes: Object.fromEntries(
            months.map((month) => [
              month,
              filteredRows.reduce(
                (sum, row) => sum + (row.monthlyVolumes[month] ?? 0),
                0,
              ),
            ]),
          ),
          total: filteredRows.reduce((sum, row) => sum + row.total, 0),
        }
      : null;

  const start = (page - 1) * pageSize;

  return {
    months,
    rows: filteredRows.slice(start, start + pageSize),
    total: filteredRows.length,
    page,
    pageSize,
    summaryRow,
  };
}

function parseUtcDate(value: string) {
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) ? null : date;
}

function normalizeRoots(values?: string[]) {
  return [...new Set((values ?? []).map(normalizeRoot).filter(Boolean))];
}
