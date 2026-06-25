import { NextRequest, NextResponse } from "next/server";

import { createPgPool, createSupabaseServiceClient } from "@/lib/supabase-server";
import {
  generateMonthRange,
  isValidMonth,
  normalizeRoot,
  buildSearchResults,
  type SearchVolumeRow,
} from "@/lib/search-term-processing";

function getEnvDebugInfo() {
  return {
    NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    DATABASE_URL: !!process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
  };
}

const TABLE_NAME = "search_term_monthly_volumes";
const VALID_PAGE_SIZES = new Set([20, 50, 100]);

type QueryFilters = {
  whereClause: string;
  params: unknown[];
};

type PageTerm = {
  searchTermNormalized: string;
  searchTerm: string;
};

type MonthlyResultRow = {
  search_term_normalized: string;
  search_month: string;
  total: string | number;
};

export async function GET(request: NextRequest) {
  console.log("ENV CHECK", getEnvDebugInfo());

  const searchParams = request.nextUrl.searchParams;
  if (searchParams.get("debug") === "env") {
    return NextResponse.json(getEnvDebugInfo());
  }

  try {
    const country = searchParams.get("country") || "US";
    const from = searchParams.get("from") || undefined;
    const to = searchParams.get("to") || undefined;
    const page = Math.max(1, Number(searchParams.get("page") || "1"));
    const pageSize = VALID_PAGE_SIZES.has(Number(searchParams.get("pageSize") || "20"))
      ? Number(searchParams.get("pageSize") || "20")
      : 20;
    const includeRoots = searchParams
      .getAll("include")
      .flatMap(splitParam)
      .map(normalizeRoot);
    const excludeRoots = searchParams
      .getAll("exclude")
      .flatMap(splitParam)
      .map(normalizeRoot);
    const hasMonthRange =
      Boolean(from && to && isValidMonth(from) && isValidMonth(to) && from <= to);
    const rangeMonths = hasMonthRange
      ? generateMonthRange(from as string, to as string)
      : [];

    let pool;
    let client;
    let supabaseFallback = false;
    let supabaseClient: ReturnType<typeof createSupabaseServiceClient> | null = null;

    try {
      pool = await createPgPool();
      client = await pool.connect();
    } catch (err: any) {
      // If `pg` cannot be loaded in the runtime (Netlify functions often
      // omit native modules), fall back to using the Supabase client. This
      // is slower for large datasets but keeps the endpoint functional.
      supabaseFallback = true;
      supabaseClient = createSupabaseServiceClient();
    }

    try {
      const filters = buildFilters({
        country,
        from,
        to,
        includeRoots,
        excludeRoots,
        hasMonthRange,
      });

      if (supabaseFallback && supabaseClient) {
        // Fallback: fetch rows via Supabase client and reuse existing
        // in-memory builder to preserve identical output shape.
        const rows = await fetchAllRowsSupabase(
          supabaseClient,
          country,
          from,
          to,
        );

        const result = buildSearchResults(rows, {
          country,
          from,
          to,
          includeRoots,
          excludeRoots,
          page,
          pageSize,
        });

        return NextResponse.json(result);
      }

      const total = await getTotalTermCount(client, filters);
      const months = hasMonthRange
        ? rangeMonths
        : await getDistinctMonths(client, filters);
      const pageTerms: PageTerm[] = total > 0
        ? await getPageTerms(client, filters, hasMonthRange, page, pageSize)
        : [];
      const monthlyRows = pageTerms.length > 0
        ? await getMonthlyVolumes(client, filters, pageTerms.map((row) => row.searchTermNormalized))
        : [];
      const rows = buildRows(pageTerms, monthlyRows, months);
      const summaryRow = includeRoots.length > 0
        ? await buildSummaryRow(client, filters, months)
        : null;

      return NextResponse.json({
        months,
        rows,
        total,
        page,
        pageSize,
        summaryRow,
      });
    } finally {
      if (client) client.release();
    }
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Search failed.",
      },
      { status: 500 },
    );
  }
}

async function getTotalTermCount(client: any, filters: QueryFilters) {
  const result = await client.query(
    `SELECT COUNT(DISTINCT search_term_normalized) AS count FROM ${TABLE_NAME} WHERE ${filters.whereClause}`,
    filters.params,
  );

  return Number(result.rows[0]?.count ?? 0);
}

async function getDistinctMonths(client: any, filters: QueryFilters) {
  const result = await client.query(
    `SELECT DISTINCT search_month FROM ${TABLE_NAME} WHERE ${filters.whereClause} ORDER BY search_month`,
    filters.params,
  );

  return result.rows.map((row: { search_month: string }) => row.search_month);
}

async function getPageTerms(
  client: any,
  filters: QueryFilters,
  hasMonthRange: boolean,
  page: number,
  pageSize: number,
) {
  const offset = (page - 1) * pageSize;
  const orderBy = hasMonthRange
    ? "total DESC, search_term ASC"
    : "search_term ASC";
  const query = `
    SELECT
      search_term_normalized,
      MIN(search_term) AS search_term,
      SUM(search_volume) AS total
    FROM ${TABLE_NAME}
    WHERE ${filters.whereClause}
    GROUP BY search_term_normalized
    ORDER BY ${orderBy}
    LIMIT $${filters.params.length + 1}
    OFFSET $${filters.params.length + 2}
  `;

  const result = await client.query(query, [
    ...filters.params,
    pageSize,
    offset,
  ]);

  return result.rows.map((row: any) => ({
    searchTermNormalized: row.search_term_normalized,
    searchTerm: row.search_term,
  }));
}

async function getMonthlyVolumes(
  client: any,
  filters: QueryFilters,
  normalizedTerms: string[],
) {
  const clause = `${filters.whereClause} AND search_term_normalized = ANY($${filters.params.length + 1})`;
  const query = `
    SELECT
      search_term_normalized,
      search_month,
      SUM(search_volume) AS total
    FROM ${TABLE_NAME}
    WHERE ${clause}
    GROUP BY search_term_normalized, search_month
    ORDER BY search_term_normalized, search_month
  `;

  const result = await client.query(query, [
    ...filters.params,
    normalizedTerms,
  ]);

  return result.rows as MonthlyResultRow[];
}

function buildRows(
  pageTerms: PageTerm[],
  monthlyRows: MonthlyResultRow[],
  months: string[],
) {
  const volumeMap = new Map<string, Record<string, number>>();

  for (const row of monthlyRows) {
    const normalized = row.search_term_normalized;
    const monthlyVolumes = volumeMap.get(normalized) ?? {};
    monthlyVolumes[row.search_month] = Number(row.total);
    volumeMap.set(normalized, monthlyVolumes);
  }

  return pageTerms.map((term) => {
    const monthlyVolumes = volumeMap.get(term.searchTermNormalized) ?? {};
    return {
      searchTerm: term.searchTerm,
      monthlyVolumes,
      total: months.reduce(
        (sum, month) => sum + (monthlyVolumes[month] ?? 0),
        0,
      ),
    };
  });
}

async function buildSummaryRow(
  client: any,
  filters: QueryFilters,
  months: string[],
) {
  const monthlyVolumes: Record<string, number> = {};
  months.forEach((month) => {
    monthlyVolumes[month] = 0;
  });

  const { rows, error } = await client.query(
    `
      SELECT search_month, SUM(search_volume) AS total
      FROM ${TABLE_NAME}
      WHERE ${filters.whereClause}
      GROUP BY search_month
      ORDER BY search_month
    `,
    filters.params,
  );

  if (error) {
    throw error;
  }

  for (const row of rows) {
    if (typeof row.search_month === "string") {
      monthlyVolumes[row.search_month] = Number(row.total ?? 0);
    }
  }

  return {
    searchTerm: "汇总",
    monthlyVolumes,
    total: Object.values(monthlyVolumes).reduce((sum, value) => sum + value, 0),
  };
}

type BuildFiltersOptions = {
  country: string;
  from?: string;
  to?: string;
  includeRoots: string[];
  excludeRoots: string[];
  hasMonthRange: boolean;
};

function buildFilters(options: BuildFiltersOptions): QueryFilters {
  const whereClauses: string[] = ["country = $1"];
  const params: unknown[] = [options.country];
  let paramIndex = 2;

  if (options.hasMonthRange && options.from && options.to) {
    whereClauses.push(`search_month >= $${paramIndex}`);
    params.push(options.from);
    paramIndex += 1;
    whereClauses.push(`search_month <= $${paramIndex}`);
    params.push(options.to);
    paramIndex += 1;
  }

  for (const root of options.includeRoots) {
    whereClauses.push(`search_term_normalized ILIKE $${paramIndex}`);
    params.push(`%${root}%`);
    paramIndex += 1;
  }

  for (const root of options.excludeRoots) {
    whereClauses.push(`search_term_normalized NOT ILIKE $${paramIndex}`);
    params.push(`%${root}%`);
    paramIndex += 1;
  }

  return {
    whereClause: whereClauses.join(" AND "),
    params,
  };
}

function splitParam(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const FETCH_BATCH_SIZE = 1000;

async function fetchAllRowsSupabase(
  supabase: ReturnType<typeof createSupabaseServiceClient>,
  selectedCountry: string,
  fromMonth?: string,
  toMonth?: string,
) {
  const allRows: SearchVolumeRow[] = [];
  let offset = 0;

  while (true) {
    let query = supabase
      .from(TABLE_NAME)
      .select(
        "country, search_term, search_term_normalized, search_month, search_volume",
      )
      .eq("country", selectedCountry)
      .order("search_month", { ascending: true })
      .range(offset, offset + FETCH_BATCH_SIZE - 1);

    if (fromMonth && toMonth) {
      query = query.gte("search_month", fromMonth).lte("search_month", toMonth);
    }

    const { data, error } = await query;

    if (error) {
      throw error;
    }

    const batch = (data ?? []) as any[];
    allRows.push(
      ...batch.map((row) => ({
        country: row.country,
        searchTerm: row.search_term,
        searchTermNormalized: row.search_term_normalized,
        searchMonth: row.search_month,
        searchVolume: row.search_volume,
      })),
    );

    if (batch.length < FETCH_BATCH_SIZE) {
      break;
    }

    offset += FETCH_BATCH_SIZE;
  }

  return allRows;
}
