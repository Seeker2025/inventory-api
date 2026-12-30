import { beforeEach, expect, test } from "vitest";
import { changePassword, createEmployee, deactivateEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, useTestApp } from "./support.ts";

const context = useTestApp();

beforeEach(async () => {
  await createEmployee(context.db, "anna", PASSWORD);
});

test("deactivating an Employee ends all of their Sessions", async () => {
  const phone = cookieFrom(await logIn(context.app, "anna", PASSWORD));
  const computer = cookieFrom(await logIn(context.app, "anna", PASSWORD));

  deactivateEmployee(context.db, "Anna");

  expect((await get(context.app, "/me", phone)).statusCode).toBe(401);
  expect((await get(context.app, "/me", computer)).statusCode).toBe(401);
});

test("a Deactivated Employee's login is refused in the same way as a wrong password", async () => {
  const wrongPassword = await logIn(context.app, "anna", "wrong horse battery");

  deactivateEmployee(context.db, "anna");
  const deactivated = await logIn(context.app, "anna", PASSWORD);

  expect(deactivated.statusCode).toBe(401);
  expect(deactivated.body).toBe(wrongPassword.body);
  expect(Object.keys(deactivated.headers)).toEqual(Object.keys(wrongPassword.headers));
});

test("deactivating an Employee doesn't affect other Employees", async () => {
  await createEmployee(context.db, "boris", PASSWORD);
  const boris = cookieFrom(await logIn(context.app, "boris", PASSWORD));

  deactivateEmployee(context.db, "anna");

  expect((await get(context.app, "/me", boris)).statusCode).toBe(200);
  expect((await logIn(context.app, "boris", PASSWORD)).statusCode).toBe(200);
});

test("a login started before a deactivation can't create a Session after it", async () => {
  // The login handler reads the Employee and starts hashing before this callback gets to run.
  context.app.addHook("preHandler", async () => {
    setImmediate(() => deactivateEmployee(context.db, "anna"));
  });

  const login = await logIn(context.app, "anna", PASSWORD);

  expect(login.statusCode).toBe(401);
  expect(login.headers["set-cookie"]).toBeUndefined();
});

test("a Deactivated Employee's username stays taken", async () => {
  deactivateEmployee(context.db, "anna");

  await expect(createEmployee(context.db, "anna", PASSWORD)).rejects.toThrow(
    'Username "anna" is already taken',
  );
});

test("an unknown Employee can't be deactivated", () => {
  expect(() => deactivateEmployee(context.db, "boris")).toThrow(
    'There is no Employee with the username "boris"',
  );
});

test("a Deactivated Employee can't be deactivated again or given a new password", async () => {
  deactivateEmployee(context.db, "anna");

  expect(() => deactivateEmployee(context.db, "anna")).toThrow('Employee "anna" is deactivated');
  await expect(changePassword(context.db, "anna", "another long password")).rejects.toThrow(
    'Employee "anna" is deactivated',
  );
});
