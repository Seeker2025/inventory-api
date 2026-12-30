import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import SqliteDatabase from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";

// Resolves to the repo's drizzle/ folder from both src/db/ and dist/db/.
const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));

export type Database = ReturnType<typeof openDatabase>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export function openDatabase(path: string) {
  mkdirSync(dirname(path), { recursive: true });
  return drizzle(new SqliteDatabase(path));
}

export function migrateDatabase(db: Database): void {
  migrate(db, { migrationsFolder });
}
