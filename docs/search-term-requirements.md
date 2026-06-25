# Amazon Monthly Search Term Requirements

## Goal

Build an internal Next.js tool for importing Amazon search term JSON files and searching monthly search volumes by term roots.

## Pages

### Search Page

- Show filters above the table:
  - Month range, using `YYYY-MM` only.
  - Include roots, entered as multiple chips.
  - Exclude roots, entered as multiple chips.
  - Page size: `20`, `50`, or `100`.
- Show a table below the filters:
  - First column is the search term.
  - Following columns are months such as `2025-12`.
  - Each cell is that term's search volume for the month.

### Upload Page

- Upload one JSON file matching the example `data.json` structure.
- Parse and aggregate weekly search volume into monthly search volume.
- Insert processed monthly rows into Supabase.
- After upload, show:
  - Read term count.
  - Inserted term count.
  - Skipped duplicate term count.
  - Inserted monthly row count.
  - Failure reason when the upload fails.

## Search Behavior

- Default country is `US`.
- Include roots use AND logic: every include root must appear in the search term.
- Exclude roots use reject logic: if any exclude root appears in the search term, the term is removed.
- Root matching is case-insensitive substring matching.
- With a month range, sort terms by total search volume in that range, descending.
- Without a month range, show all available months and sort terms alphabetically.
- Pagination supports `20`, `50`, and `100` rows.
- The backend must apply filters, grouping, and pagination in the database and avoid loading the full result set into memory before paging.
- When include roots are present, insert a first summary row that totals every filtered term for each displayed month. This summary is calculated across all filtered results, not only the current page.

## Import Behavior

- If `searchTerm + country` already exists in the database, skip the entire term.
- Do not fill missing months for existing terms.
- Do not overwrite existing terms.
- First version is designed for hundreds to thousands of terms per file. Very large background import jobs are out of scope.

## Acceptance Criteria

- The example JSON can be uploaded and produces monthly rows.
- Re-uploading the same JSON skips all already imported terms.
- Include roots, exclude roots, and case-insensitive matching work as specified.
- Month-range sorting uses the selected month totals.
- No-month sorting uses alphabetical search term order.
- Summary row appears only when include roots exist and totals all filtered results.
- Page size changes the number of returned term rows.
