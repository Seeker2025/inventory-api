import { beforeEach, expect, test } from "vitest";
import { changePassword, createEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, useTestApp } from "./support.ts";

const NEW_PASSWORD = "another long password";

const context = useTestApp();

beforeEach(async () => {
  await createEmployee(context.db, "anna", PASSWORD);
});

test("changing a password ends all of the Employee's Sessions and replaces the old password", async () => {
  const phone = cookieFrom(await logIn(context.app, "anna", PASSWORD));
  const computer = cookieFrom(await logIn(context.app, "anna", PASSWORD));

  await changePassword(context.db, "Anna", NEW_PASSWORD);

  expect((await get(context.app, "/me", phone)).statusCode).toBe(401);
  expect((await get(context.app, "/me", computer)).statusCode).toBe(401);
  expect((await logIn(context.app, "anna", PASSWORD)).statusCode).toBe(401);
  expect((await logIn(context.app, "anna", NEW_PASSWORD)).statusCode).toBe(200);
});

test("changing a password doesn't affect other Employees", async () => {
  await createEmployee(context.db, "boris", PASSWORD);
  const boris = cookieFrom(await logIn(context.app, "boris", PASSWORD));

  await changePassword(context.db, "anna", NEW_PASSWORD);

  expect((await get(context.app, "/me", boris)).statusCode).toBe(200);
  expect((await logIn(context.app, "boris", PASSWORD)).statusCode).toBe(200);
});

test.each([
  ["an unknown Employee", "boris", NEW_PASSWORD, 'There is no Employee with the username "boris"'],
  ["an invalid password", "anna", "too short", "Password must be 12 to 128 characters"],
])("%s is refused and nothing changes", async (_description, username, password, message) => {
  const cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));

  await expect(changePassword(context.db, username, password)).rejects.toThrow(message);

  expect((await get(context.app, "/me", cookie)).statusCode).toBe(200);
  expect((await logIn(context.app, "anna", PASSWORD)).statusCode).toBe(200);
  expect((await logIn(context.app, "boris", NEW_PASSWORD)).statusCode).toBe(401);
});

test("a login started before a password change can't create a Session after it", async () => {
  const change = changePassword(context.db, "anna", NEW_PASSWORD);
  // Hashing runs on four threads in order of arrival. The change takes one of them, so the last of
  // these logins can only start hashing once a thread is free, and finishes after the change.
  const logins = await Promise.all(
    Array.from({ length: 5 }, () => logIn(context.app, "anna", PASSWORD)),
  );
  await change;

  expect(logins[4].statusCode).toBe(401);
  expect(logins[4].headers["set-cookie"]).toBeUndefined();
  for (const login of logins.filter(({ statusCode }) => statusCode === 200)) {
    expect((await get(context.app, "/me", cookieFrom(login))).statusCode).toBe(401);
  }
});
