import { expect, test } from "vitest";
import { useTestApp } from "./support.ts";

const context = useTestApp();

test("a route with no marking returns 401 and its handler doesn't run", async () => {
  let handlerRan = false;
  context.app.get("/unmarked", async () => {
    handlerRan = true;
    return { secret: true };
  });

  const response = await context.app.inject({ method: "GET", url: "/unmarked" });

  expect(response.statusCode).toBe(401);
  expect(response.json()).toEqual({ error: "Unauthorized" });
  expect(handlerRan).toBe(false);
});

test("a route marked as public is available without authentication", async () => {
  context.app.get("/open", { config: { public: true } }, async () => ({ open: true }));

  const response = await context.app.inject({ method: "GET", url: "/open" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({ open: true });
});

test("an unknown URL returns the same 401 as a protected route", async () => {
  context.app.get("/unmarked", async () => ({ secret: true }));

  const unknown = await context.app.inject({ method: "GET", url: "/unknown" });
  const unmarked = await context.app.inject({ method: "GET", url: "/unmarked" });

  expect(unknown.statusCode).toBe(401);
  expect(unknown.body).toBe(unmarked.body);
});

test("a route registered inside a plugin is protected too", async () => {
  context.app.register(async (plugin) => {
    plugin.get("/nested", async () => ({ secret: true }));
  });

  const response = await context.app.inject({ method: "GET", url: "/nested" });

  expect(response.statusCode).toBe(401);
});
