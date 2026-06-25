import { NextRequest, NextResponse } from "next/server";

import {
  aggregateSearchTermFile,
  type RawSearchTermFile,
} from "@/lib/search-term-processing";
import {
  createSupabaseServiceClient,
  createPgPool,
  type SearchTermVolumeRecord,
} from "@/lib/supabase-server";

function getEnvDebugInfo() {
  return {
    NEXT_PUBLIC_SUPABASE_URL: !!process.env.NEXT_PUBLIC_SUPABASE_URL,
    SUPABASE_SERVICE_ROLE_KEY: !!process.env.SUPABASE_SERVICE_ROLE_KEY,
    DATABASE_URL: !!process.env.DATABASE_URL,
    NODE_ENV: process.env.NODE_ENV,
  };
}

const TABLE_NAME = "search_term_monthly_volumes";
const INSERT_BATCH_SIZE = 500;

export async function POST(request: NextRequest) {
  console.log("ENV CHECK", getEnvDebugInfo());

  try {
    const formData = await request.formData();
    const file = formData.get("file");

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a JSON file using the file field." },
        { status: 400 },
      );
    }

    const parsed = JSON.parse(await file.text()) as RawSearchTermFile;
    const terms = aggregateSearchTermFile(parsed);
    const supabase = createSupabaseServiceClient();
    const existingKeys = await fetchExistingKeys(
      [...new Set(terms.map((term) => term.country))],
    );
    const rowsToInsert: SearchTermVolumeRecord[] = [];
    let skippedTerms = 0;
    let insertedTerms = 0;

    for (const term of terms) {
      const key = makeTermKey(term.country, term.searchTermNormalized);

      if (existingKeys.has(key)) {
        skippedTerms += 1;
        continue;
      }

      insertedTerms += 1;
      existingKeys.add(key);

      for (const [month, volume] of Object.entries(term.monthlyVolumes)) {
        rowsToInsert.push({
          country: term.country,
          search_term: term.searchTerm,
          search_term_normalized: term.searchTermNormalized,
          search_month: month,
          search_volume: volume,
          source_file_name: file.name,
        });
      }
    }

    if (rowsToInsert.length > 0) {
      await insertBatchWithPgPool(rowsToInsert);
    }

    return NextResponse.json({
      readTerms: terms.length,
      insertedTerms,
      skippedTerms,
      insertedMonthlyRows: rowsToInsert.length,
      failedReason: null,
    });

    async function fetchExistingKeys(countries: string[]) {
      const keys = new Set<string>();

      for (const country of countries) {
        const { data, error } = await supabase
          .from(TABLE_NAME)
          .select("country, search_term_normalized")
          .eq("country", country);

        if (error) {
          throw error;
        }

        for (const row of data ?? []) {
          keys.add(makeTermKey(row.country, row.search_term_normalized));
        }
      }

      return keys;
    }
  } catch (error) {
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : "Upload failed.",
        failedReason: error instanceof Error ? error.message : "Upload failed.",
      },
      { status: 500 },
    );
  }
}

async function insertBatchWithPgPool(rows: SearchTermVolumeRecord[]) {
  try {
    const pool = await createPgPool();
    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      for (let index = 0; index < rows.length; index += INSERT_BATCH_SIZE) {
        const batch = rows.slice(index, index + INSERT_BATCH_SIZE);
        const values: any[] = [];
        const placeholders: string[] = [];
        let paramIndex = 1;

        for (const row of batch) {
          placeholders.push(
            `($${paramIndex}, $${paramIndex + 1}, $${paramIndex + 2}, $${paramIndex + 3}, $${paramIndex + 4}, $${paramIndex + 5})`
          );
          values.push(
            row.country,
            row.search_term,
            row.search_term_normalized,
            row.search_month,
            row.search_volume,
            row.source_file_name
          );
          paramIndex += 6;
        }

        const query = `
          INSERT INTO ${TABLE_NAME} 
          (country, search_term, search_term_normalized, search_month, search_volume, source_file_name)
          VALUES ${placeholders.join(", ")}
          ON CONFLICT (country, search_term_normalized, search_month) DO NOTHING
        `;

        await client.query(query, values);
      }

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (err: any) {
    // If `pg` cannot be loaded in the runtime (Netlify function environment),
    // fall back to using Supabase client to insert rows. This is slower but
    // avoids requiring the native `pg` package to be bundled into the function.
    console.warn("pg unavailable, falling back to supabase client:", err && err.message ? err.message : err);

    const supabase = createSupabaseServiceClient();

    for (let index = 0; index < rows.length; index += INSERT_BATCH_SIZE) {
      const batch = rows.slice(index, index + INSERT_BATCH_SIZE).map((row) => ({
        country: row.country,
        search_term: row.search_term,
        search_term_normalized: row.search_term_normalized,
        search_month: row.search_month,
        search_volume: row.search_volume,
        source_file_name: row.source_file_name,
      }));

      const { error } = await supabase
        .from(TABLE_NAME)
        .upsert(batch, { onConflict: "country,search_term_normalized,search_month" });

      if (error) {
        throw error;
      }
    }
  }
}

function makeTermKey(country: string, normalizedTerm: string) {
  return `${country.toUpperCase()}::${normalizedTerm}`;
}
