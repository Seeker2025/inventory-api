import { beforeEach, expect, test } from "vitest";
import { buildApp } from "../src/app.ts";
import { createEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, logOut, PASSWORD, useTestApp } from "./support.ts";

const context = useTestApp();

beforeEach(async () => {
  await createEmployee(context.db, "anna", PASSWORD);
});

test("logging out ends the Session on the server and clears the cookie", async () => {
  const cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));

  const logout = await logOut(context.app, cookie);

  expect(logout.statusCode).toBe(204);
  expect(logout.body).toBe("");
  expect(logout.cookies).toEqual([
    {
      name: "session",
      value: "",
      path: "/",
      maxAge: 0,
      httpOnly: true,
      secure: true,
      sameSite: "Strict",
    },
  ]);
  expect((await get(context.app, "/me", cookie)).statusCode).toBe(401);
});

test("logging out leaves the Employee's other Sessions working", async () => {
  const phone = cookieFrom(await logIn(context.app, "anna", PASSWORD));
  const computer = cookieFrom(await logIn(context.app, "anna", PASSWORD));

  await logOut(context.app, phone);

  expect((await get(context.app, "/me", computer)).statusCode).toBe(200);
});

test("logging out without a valid Session returns 401", async () => {
  const cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));
  await logOut(context.app, cookie);

  expect((await logOut(context.app)).statusCode).toBe(401);
  expect((await logOut(context.app, cookie)).statusCode).toBe(401);
});

test("the clearing cookie isn't Secure when that is turned off", async () => {
  const insecureApp = buildApp(context.db, { cookieSecure: false });
  const cookie = cookieFrom(await logIn(insecureApp, "anna", PASSWORD));

  const [cleared] = (await logOut(insecureApp, cookie)).cookies;
  await insecureApp.close();

  expect(cleared.maxAge).toBe(0);
  expect(cleared.secure).toBeUndefined();
});
