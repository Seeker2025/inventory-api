import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createEmployee } from "../src/employees.ts";
import { PASSWORD, useTestApp } from "./support.ts";

const START = Date.parse("2026-01-01T09:00:00.000Z");
const MINUTE = 60_000;

const context = useTestApp();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: START });
  await createEmployee(context.db, "anna", PASSWORD);
});

afterEach(() => {
  vi.useRealTimers();
});

interface Attempt {
  username?: string;
  password?: string;
  /** The address that the connection comes from. */
  ip?: string;
  forwardedFor?: string;
}

function attempt({
  username = "anna",
  password = PASSWORD,
  ip = "203.0.113.1",
  forwardedFor,
}: Attempt = {}) {
  return context.app.inject({
    method: "POST",
    url: "/login",
    remoteAddress: ip,
    headers: forwardedFor ? { "x-forwarded-for": forwardedFor } : {},
    payload: { username, password },
  });
}

/** Makes several attempts with a wrong password in parallel and returns their status codes. */
async function fail(times: number, options: Attempt = {}): Promise<number[]> {
  const attempts = Array.from({ length: times }, () =>
    attempt({ ...options, password: "wrong horse battery" }),
  );
  return (await Promise.all(attempts)).map((response) => response.statusCode).sort();
}

test("after five failed attempts, even the correct password returns 429 with Retry-After", async () => {
  expect(await fail(5)).toEqual([401, 401, 401, 401, 401]);

  vi.setSystemTime(START + 10 * MINUTE);
  const response = await attempt();

  expect(response.statusCode).toBe(429);
  expect(response.headers["retry-after"]).toBe("300");
  expect(response.json()).toEqual({ error: "Too Many Requests" });
  expect(response.headers["set-cookie"]).toBeUndefined();
});

test("login works again after 15 minutes, however many attempts were refused", async () => {
  await fail(5);

  vi.setSystemTime(START + 15 * MINUTE - 1);
  const refused = await attempt();
  expect(refused.statusCode).toBe(429);
  expect(refused.headers["retry-after"]).toBe("1");

  vi.setSystemTime(START + 15 * MINUTE);
  expect((await attempt()).statusCode).toBe(200);
});

test("a successful login resets the counter", async () => {
  await fail(4);
  expect((await attempt()).statusCode).toBe(200);

  expect(await fail(5)).toEqual([401, 401, 401, 401, 401]);
  expect((await attempt()).statusCode).toBe(429);
});

test("the username's letter case doesn't create a new counter", async () => {
  await fail(3);
  await fail(2, { username: "ANNA" });

  expect((await attempt({ username: "Anna" })).statusCode).toBe(429);
});

test.each(["127.0.0.1", "::1", "::ffff:127.0.0.1"])(
  "behind a proxy at %s, clients are told apart by the address that the proxy added",
  async (ip) => {
    // A client can send the header too; the proxy appends the real address after the forged one.
    await fail(5, { ip, forwardedFor: "198.51.100.1, 203.0.113.1" });

    const sameClient = await attempt({ ip, forwardedFor: "198.51.100.2, 203.0.113.1" });
    const otherClient = await attempt({ ip, forwardedFor: "198.51.100.1, 203.0.113.2" });

    expect(sameClient.statusCode).toBe(429);
    expect(otherClient.statusCode).toBe(200);
  },
);

test("X-Forwarded-For is ignored when the connection isn't from a loopback address", async () => {
  await fail(5, { ip: "192.168.0.10", forwardedFor: "203.0.113.1" });

  const response = await attempt({ ip: "192.168.0.10", forwardedFor: "203.0.113.2" });

  expect(response.statusCode).toBe(429);
});

test("an attempt removes other clients' expired counters from memory and no others", async () => {
  await fail(5);
  vi.setSystemTime(START + 1);
  await fail(5, { ip: "203.0.113.2" });

  vi.setSystemTime(START + 15 * MINUTE);
  await fail(1, { ip: "203.0.113.3" });

  expect((await attempt({ ip: "203.0.113.2" })).statusCode).toBe(429);
  // Back when the expired counter would still refuse logins, so a 200 means that it was removed.
  vi.setSystemTime(START + 1);
  expect((await attempt()).statusCode).toBe(200);
});

test("login works again after 15 minutes even if the system clock was set back before", async () => {
  vi.setSystemTime(START + 60 * MINUTE);
  await fail(1, { ip: "203.0.113.2" });
  vi.setSystemTime(START);
  await fail(5);

  vi.setSystemTime(START + 15 * MINUTE);
  expect((await attempt()).statusCode).toBe(200);
});

test("parallel requests can't get more than five attempts through", async () => {
  expect(await fail(8)).toEqual([401, 401, 401, 401, 401, 429, 429, 429]);
});

test("usernames and IP addresses are counted separately", async () => {
  await createEmployee(context.db, "boris", PASSWORD);
  await fail(5);

  expect((await attempt()).statusCode).toBe(429);
  expect((await attempt({ username: "boris" })).statusCode).toBe(200);
  expect((await attempt({ ip: "203.0.113.2" })).statusCode).toBe(200);
  // Those successful logins reset their own counters only.
  expect((await attempt()).statusCode).toBe(429);
});

test("an unknown username is limited in the same way as an existing one", async () => {
  expect(await fail(5, { username: "nobody" })).toEqual(await fail(5));

  const unknown = await attempt({ username: "nobody" });
  const existing = await attempt();

  expect(unknown.statusCode).toBe(429);
  expect(unknown.body).toBe(existing.body);
  // The responses may be sent in different seconds.
  expect(unknown.headers).toEqual({ ...existing.headers, date: expect.any(String) });
});
