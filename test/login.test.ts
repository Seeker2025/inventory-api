import { expect, test } from "vitest";
import { createEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, useTestApp } from "./support.ts";

const context = useTestApp();

test("an Employee logs in and GET /me shows who is logged in", async () => {
  await createEmployee(context.db, "anna", PASSWORD);

  const login = await logIn(context.app, "anna", PASSWORD);
  expect(login.statusCode).toBe(200);
  expect(login.json()).toEqual({ id: expect.any(Number), username: "anna" });

  const me = await get(context.app, "/me", cookieFrom(login));
  expect(me.statusCode).toBe(200);
  expect(me.json()).toEqual(login.json());
});

test("the username's letter case doesn't matter, when creating an Employee or logging in", async () => {
  await createEmployee(context.db, "Anna.K", PASSWORD);

  const login = await logIn(context.app, "ANNA.k", PASSWORD);

  expect(login.statusCode).toBe(200);
  expect(login.json().username).toBe("anna.k");
});

test("an unknown username and a wrong password return an identical 401 without a cookie", async () => {
  await createEmployee(context.db, "anna", PASSWORD);

  const wrongPassword = await logIn(context.app, "anna", "wrong horse battery");
  const unknownUsername = await logIn(context.app, "boris", PASSWORD);

  expect(wrongPassword.statusCode).toBe(401);
  expect(unknownUsername.statusCode).toBe(401);
  expect(unknownUsername.body).toBe(wrongPassword.body);
  expect(Object.keys(unknownUsername.headers)).toEqual(Object.keys(wrongPassword.headers));
  expect(wrongPassword.headers["set-cookie"]).toBeUndefined();
});

test("an unknown username takes as long to refuse as a wrong password", async () => {
  await createEmployee(context.db, "anna", PASSWORD);
  // The fastest of several attempts is the least affected by whatever else the machine is doing.
  async function fastestLogin(username: string): Promise<number> {
    const durations: number[] = [];
    for (let attempt = 0; attempt < 3; attempt++) {
      const start = performance.now();
      await logIn(context.app, username, "wrong horse battery");
      durations.push(performance.now() - start);
    }
    return Math.min(...durations);
  }

  const wrongPassword = await fastestLogin("anna");
  const unknownUsername = await fastestLogin("boris");

  expect(unknownUsername).toBeGreaterThan(wrongPassword / 2);
});

test("well-formed credentials that break the username or password rules return 401", async () => {
  expect((await logIn(context.app, "a", PASSWORD)).statusCode).toBe(401);
  expect((await logIn(context.app, "anna", "")).statusCode).toBe(401);
});

test("a username with a character that only becomes valid in lower case returns 401", async () => {
  await createEmployee(context.db, "kate", PASSWORD);

  // The Kelvin sign, which becomes a Latin "k" in lower case.
  expect((await logIn(context.app, "\u212Aate", PASSWORD)).statusCode).toBe(401);
});

test.each([
  ["invalid JSON", "{"],
  ["an empty body", ""],
  ["null", "null"],
  ["an array", "[]"],
  ["a missing password", '{"username":"anna"}'],
  ["a missing username", '{"password":"correct horse battery"}'],
  ["a username that isn't a string", '{"username":1,"password":"correct horse battery"}'],
  ["a password that isn't a string", '{"username":"anna","password":null}'],
])("POST /login with %s returns 400", async (_description, payload) => {
  const headers = { "content-type": "application/json" };
  const response = await context.app.inject({ method: "POST", url: "/login", headers, payload });

  expect(response.statusCode).toBe(400);
});

test("POST /login without a body returns 400", async () => {
  const response = await context.app.inject({ method: "POST", url: "/login" });

  expect(response.statusCode).toBe(400);
});
