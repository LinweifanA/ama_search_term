# Amazon Monthly Search Term Design

## Stack

- Next.js App Router.
- TypeScript.
- Tailwind CSS with Ant Design component library.
- Supabase for persistence.
- No login in version one. Supabase service role key is used only in server code.

## Data Model

Use one monthly detail table:

```sql
search_term_monthly_volumes
```

Each row stores one term's volume for one month.

Core fields:

- `id`
- `country`
- `search_term`
- `search_term_normalized`
- `search_month`
- `search_volume`
- `source_file_name`
- `imported_at`

`search_month` is stored as `YYYY-MM` text so lexical comparison matches chronological month order.

Recommended constraints and indexes:

- Unique `(country, search_term_normalized, search_month)`.
- Index `(country, search_term_normalized)`.
- Index `(country, search_month)`.
- Trigram GIN index on `search_term_normalized` for substring root matching, e.g. `CREATE INDEX idx_search_term_normalized_trgm ON search_term_monthly_volumes USING gin (search_term_normalized gin_trgm_ops);`

## Import Flow

1. Upload JSON with `multipart/form-data`.
2. Validate `searchTerms` is an array.
3. For each term, normalize `searchTerm` with trim, whitespace collapse, and lowercase.
4. Check existing terms by `(country, search_term_normalized)`.
5. Skip existing terms entirely.
6. For new terms, aggregate each weekly `weekSearch` into monthly values:
   - Same-month week: add full value to that month.
   - Cross-month week: count inclusive days in each month, allocate by day ratio, and use `Math.round`.
7. Insert monthly rows in batches.

## Search Flow

1. Read query params: `country`, `from`, `to`, `include`, `exclude`, `page`, `pageSize`.
2. Fetch filtered monthly rows for the country and optional month range from the database. Apply grouping, filtering, and pagination in the database to avoid loading the full result set into server memory.
3. Group rows by normalized search term.
4. Apply include and exclude filters with case-insensitive substring matching.
5. Build display month columns:
   - If a range exists, generate every month in the range.
   - Otherwise, use all available months from filtered rows.
6. Sort:
   - With a range, by total selected-month volume descending.
   - Without a range, by search term alphabetically.
7. Calculate summary row when include roots exist.
8. Return paginated rows, total count, month columns, and optional summary row.

## Environment

Required variables:

```env
NEXT_PUBLIC_SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
```

## Verification

- Unit tests cover month allocation, duplicate-normalization helpers, filtering, sorting, summary totals, and pagination.
- Manual verification covers upload page feedback and search page table rendering once Supabase credentials are configured.
