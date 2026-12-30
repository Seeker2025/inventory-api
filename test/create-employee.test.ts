import { expect, test } from "vitest";
import { createEmployee } from "../src/employees.ts";
import { logIn, PASSWORD, useTestApp } from "./support.ts";

const context = useTestApp();

async function loginStatus(username: string, password: string): Promise<number> {
  return (await logIn(context.app, username, password)).statusCode;
}

test.each(["abc", "a".repeat(32), "Anna_K-2.0", "-._"])(
  "the username %j is valid",
  async (name) => {
    await createEmployee(context.db, name, PASSWORD);

    expect(await loginStatus(name, PASSWORD)).toBe(200);
  },
);

test.each([
  "",
  "ab",
  "a".repeat(33),
  "anna k",
  "anna\n",
  "анна",
  "anna@shop",
  // The Kelvin sign, which becomes a Latin "k" in lower case.
  "an\u212A",
])("the username %j is refused", async (name) => {
  await expect(createEmployee(context.db, name, PASSWORD)).rejects.toThrow(/username must be/i);

  expect(await loginStatus(name, PASSWORD)).toBe(401);
});

test.each([12, 128])("a password of %i characters is valid", async (length) => {
  await createEmployee(context.db, "anna", "я".repeat(length));

  expect(await loginStatus("anna", "я".repeat(length))).toBe(200);
});

test.each([0, 11, 129])("a password of %i characters is refused", async (length) => {
  const password = "я".repeat(length);
  await expect(createEmployee(context.db, "anna", password)).rejects.toThrow(/password must be/i);

  expect(await loginStatus("anna", password)).toBe(401);
});

test("a taken username is refused in any letter case, and the Employee who has it is unchanged", async () => {
  await createEmployee(context.db, "anna", PASSWORD);

  await expect(createEmployee(context.db, "Anna", "another long password")).rejects.toThrow(
    'Username "anna" is already taken',
  );

  expect(await loginStatus("anna", PASSWORD)).toBe(200);
  expect(await loginStatus("anna", "another long password")).toBe(401);
});
