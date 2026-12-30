import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { buildApp } from "../src/app.ts";
import { createEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, useTestApp } from "./support.ts";

const LOGIN_TIME = Date.parse("2026-01-01T09:00:00.000Z");
const SEVEN_DAYS_LATER = Date.parse("2026-01-08T09:00:00.000Z");

const context = useTestApp();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: LOGIN_TIME });
  await createEmployee(context.db, "anna", PASSWORD);
});

afterEach(() => {
  vi.useRealTimers();
});

/** Logs in and returns the Session cookie as a browser would send it back. */
async function sessionCookie(): Promise<string> {
  return cookieFrom(await logIn(context.app, "anna", PASSWORD));
}

test("GET /me returns 401 without a cookie or with an unknown token", async () => {
  expect((await get(context.app, "/me")).statusCode).toBe(401);
  expect((await get(context.app, "/me", "session=unknown")).statusCode).toBe(401);
});

test("an unknown URL returns 404 with a valid Session", async () => {
  expect((await get(context.app, "/unknown", await sessionCookie())).statusCode).toBe(404);
});

test("a Session works just before seven days have passed and isn't extended by use", async () => {
  const cookie = await sessionCookie();

  vi.setSystemTime(SEVEN_DAYS_LATER - 1);
  expect((await get(context.app, "/me", cookie)).statusCode).toBe(200);

  vi.setSystemTime(SEVEN_DAYS_LATER);
  expect((await get(context.app, "/me", cookie)).statusCode).toBe(401);
});

test("an Employee can have several Sessions at once", async () => {
  const phone = await sessionCookie();
  const computer = await sessionCookie();

  expect(phone).not.toBe(computer);
  expect((await get(context.app, "/me", phone)).statusCode).toBe(200);
  expect((await get(context.app, "/me", computer)).statusCode).toBe(200);
});

test("logging in again in the same browser replaces its Session", async () => {
  const otherDevice = await sessionCookie();
  const before = await sessionCookie();

  const after = cookieFrom(await logIn(context.app, "anna", PASSWORD, before));

  expect((await get(context.app, "/me", before)).statusCode).toBe(401);
  expect((await get(context.app, "/me", after)).statusCode).toBe(200);
  expect((await get(context.app, "/me", otherDevice)).statusCode).toBe(200);
});

test("a failed login leaves the browser's Session working", async () => {
  const cookie = await sessionCookie();

  const failed = await logIn(context.app, "anna", "wrong horse battery", cookie);

  expect(failed.statusCode).toBe(401);
  expect(failed.headers["set-cookie"]).toBeUndefined();
  expect((await get(context.app, "/me", cookie)).statusCode).toBe(200);
});

test("a successful login deletes all expired Sessions and no others", async () => {
  await createEmployee(context.db, "boris", PASSWORD);
  const expired = await sessionCookie();
  vi.setSystemTime(LOGIN_TIME + 1);
  const stillValid = await sessionCookie();

  vi.setSystemTime(SEVEN_DAYS_LATER);
  await logIn(context.app, "boris", PASSWORD);

  expect((await get(context.app, "/me", stillValid)).statusCode).toBe(200);
  // Back when the expired Session would still be valid, so a 401 means that it was deleted.
  vi.setSystemTime(LOGIN_TIME + 1);
  expect((await get(context.app, "/me", expired)).statusCode).toBe(401);
});

test("the cookie is protected, applies to the whole site and expires with the Session", async () => {
  const [cookie] = (await logIn(context.app, "anna", PASSWORD)).cookies;

  expect(cookie).toEqual({
    name: "session",
    value: expect.any(String),
    path: "/",
    maxAge: 604_800,
    httpOnly: true,
    secure: true,
    sameSite: "Strict",
  });
});

test("the cookie isn't Secure when that is turned off", async () => {
  const insecureApp = buildApp(context.db, { cookieSecure: false });

  const [cookie] = (await logIn(insecureApp, "anna", PASSWORD)).cookies;
  await insecureApp.close();

  expect(cookie.secure).toBeUndefined();
  expect(cookie.httpOnly).toBe(true);
});

test("the database holds neither the password nor the Session token", async () => {
  const [cookie] = (await logIn(context.app, "anna", PASSWORD)).cookies;

  const contents = context.db.$client.serialize();

  expect(contents.includes("anna")).toBe(true);
  expect(contents.includes(PASSWORD)).toBe(false);
  expect(contents.includes(cookie.value)).toBe(false);
  expect(contents.includes(Buffer.from(cookie.value, "base64url"))).toBe(false);
});
