import { expect, test } from "vitest";
import { loadConfig } from "../src/config.ts";

test("the Session cookie is Secure by default", () => {
  expect(loadConfig({}).cookieSecure).toBe(true);
});

test("COOKIE_SECURE accepts true and false", () => {
  expect(loadConfig({ COOKIE_SECURE: "true" }).cookieSecure).toBe(true);
  expect(loadConfig({ COOKIE_SECURE: "false" }).cookieSecure).toBe(false);
});

test.each(["0", "no", "False", " false"])("COOKIE_SECURE=%j is refused", (value) => {
  expect(() => loadConfig({ COOKIE_SECURE: value })).toThrow(/COOKIE_SECURE must be/);
});
