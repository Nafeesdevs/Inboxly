import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { env } from "@inboxly/shared";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

let sqlClient: ReturnType<typeof postgres> | undefined;
let database: Database | undefined;

/**
 * Hosted Postgres (Neon, Supabase…) connection strings may include `channel_binding=…`,
 * which the postgres driver would forward to the server as an unknown setting. Drop it;
 * `sslmode=require` is kept and understood.
 */
export function cleanDatabaseUrl(url: string): string {
  try {
    const u = new URL(url);
    u.searchParams.delete("channel_binding");
    return u.toString();
  } catch {
    return url;
  }
}

/** Lazily-created singleton so importing this module never opens a connection. */
export function db(): Database {
  if (!database) {
    sqlClient = postgres(cleanDatabaseUrl(env().DATABASE_URL), { max: 10, prepare: false });
    database = drizzle(sqlClient, { schema });
  }
  return database;
}

export function rawSql(): ReturnType<typeof postgres> {
  if (!sqlClient) db();
  return sqlClient!;
}

export async function closeDb(): Promise<void> {
  await sqlClient?.end({ timeout: 5 });
  sqlClient = undefined;
  database = undefined;
}
