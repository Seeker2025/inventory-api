import { afterEach, beforeEach, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { type Database, migrateDatabase, openDatabase } from "../src/db/client.ts";

let db: Database;
let app: ReturnType<typeof buildApp>;

beforeEach(() => {
  db = openDatabase(":memory:");
  migrateDatabase(db);
  app = buildApp(db);
});

afterEach(async () => {
  await app.close();
  db.$client.close();
});

test("a route with no marking returns 401 and its handler doesn't run", async () => {
  let handlerRan = false;
  app.get("/unmarked", async () => {
    handlerRan = true;
    return { secret: true };
  });

  const response = await app.inject({ method: "GET", url: "/unmarked" });

  expect(response.statusCode).toBe(401);
  expect(response.json()).toEqual({ error: "Unauthorized" });
  expect(handlerRan).toBe(false);
});

test("a route marked as public is available without authentication", async () => {
  app.get("/open", { config: { public: true } }, async () => ({ open: true }));

  const response = await app.inject({ method: "GET", url: "/open" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ open: true });
});

test("an unknown URL returns the same 401 as a protected route", async () => {
  app.get("/unmarked", async () => ({ secret: true }));

  const unknown = await app.inject({ method: "GET", url: "/unknown" });
  const unmarked = await app.inject({ method: "GET", url: "/unmarked" });

  expect(unknown.statusCode).toBe(401);
  expect(unknown.body).toBe(unmarked.body);
});

test("a route registered inside a plugin is protected too", async () => {
  app.register(async (plugin) => {
    plugin.get("/nested", async () => ({ secret: true }));
  });

  const response = await app.inject({ method: "GET", url: "/nested" });

  expect(response.statusCode).toBe(401);
});
