import { afterEach, beforeEach } from "vitest";
import { buildApp } from "../src/app.ts";
import { type Database, migrateDatabase, openDatabase } from "../src/db/client.ts";

export const PASSWORD = "correct horse battery";

type App = ReturnType<typeof buildApp>;

/** Gives each test in the file its own application on a migrated in-memory database. */
export function useTestApp(): { db: Database; app: App } {
  const context = {} as { db: Database; app: App };

  beforeEach(() => {
    context.db = openDatabase(":memory:");
    migrateDatabase(context.db);
    context.app = buildApp(context.db);
  });

  afterEach(async () => {
    await context.app.close();
    context.db.$client.close();
  });

  return context;
}

/** Pass a cookie to log in from a browser that already has one. */
export function logIn(app: App, username: string, password: string, cookie?: string) {
  const headers = cookie ? { cookie } : {};
  return app.inject({ method: "POST", url: "/login", headers, payload: { username, password } });
}

export function logOut(app: App, cookie?: string) {
  return app.inject({ method: "POST", url: "/logout", headers: cookie ? { cookie } : {} });
}

/** Returns the response's cookie as a browser would send it back. */
export function cookieFrom(response: Awaited<ReturnType<typeof logIn>>): string {
  const [cookie] = response.cookies;
  return `${cookie.name}=${cookie.value}`;
}

export function get(app: App, url: string, cookie?: string) {
  return app.inject({ method: "GET", url, headers: cookie ? { cookie } : {} });
}

export function post(app: App, url: string, payload: object, cookie?: string) {
  return app.inject({ method: "POST", url, headers: cookie ? { cookie } : {}, payload });
}

export function patch(app: App, url: string, payload: object, cookie?: string) {
  return app.inject({ method: "PATCH", url, headers: cookie ? { cookie } : {}, payload });
}
