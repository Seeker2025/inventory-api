import { sql } from "drizzle-orm";
import { afterEach, beforeEach, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { type Database, migrateDatabase, openDatabase } from "../src/db/client.ts";

let db: Database;
let app: ReturnType<typeof buildApp>;

beforeEach(() => {
  db = openDatabase(":memory:");
  app = buildApp(db);
});

afterEach(async () => {
  await app.close();
  db.$client.close();
});

test("GET /health returns 200 when the database responds", async () => {
  const response = await app.inject({ method: "GET", url: "/health" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ status: "ok" });
});

test("GET /health returns 503 without error details when the database is unavailable", async () => {
  db.$client.close();

  const response = await app.inject({ method: "GET", url: "/health" });

  expect(response.statusCode).toBe(503);
  expect(response.json()).toEqual({ status: "error" });
});

test("migrations apply to an empty database", () => {
  migrateDatabase(db);

  const tables = db.all(sql`select name from sqlite_master where name = '__drizzle_migrations'`);
  expect(tables).toHaveLength(1);
});
