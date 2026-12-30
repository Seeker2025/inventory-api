import { beforeEach, expect, test } from "vitest";
import { createEmployee, type Employee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, post, useTestApp } from "./support.ts";

const context = useTestApp();
let anna: Employee;
let cookie: string;

beforeEach(async () => {
  anna = await createEmployee(context.db, "anna", PASSWORD);
  cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));
});

/** Creates a Product with the unit in its SKU and returns its id. */
async function createProduct(unit: string): Promise<number> {
  const fields = { name: `Product in ${unit}`, sku: `SKU-${unit}`, unit };
  const response = await post(context.app, "/products", fields, cookie);
  expect(response.statusCode).toBe(201);
  return response.json().id;
}

function recordReceipt(productId: number | string, fields: object) {
  return post(context.app, `/products/${productId}/receipts`, fields, cookie);
}

/** Returns the Stock of every Product by its id. */
async function listStock(): Promise<Record<number, number>> {
  const response = await get(context.app, "/products", cookie);
  expect(response.statusCode).toBe(200);
  const products: { id: number; stock: number }[] = response.json();
  return Object.fromEntries(products.map(({ id, stock }) => [id, stock]));
}

test("an Employee records a Receipt, and the Product's Stock grows by its quantity", async () => {
  const productId = await createProduct("kg");
  const before = Date.now();

  const response = await recordReceipt(productId, { quantity: 1.25, note: "From the market" });

  expect(response.statusCode).toBe(201);
  const receipt = response.json();
  expect(receipt).toEqual({
    id: expect.any(Number),
    type: "receipt",
    quantity: 1.25,
    note: "From the market",
    time: expect.any(String),
    author: { id: anna.id, username: "anna" },
  });
  expect(new Date(receipt.time).toISOString()).toBe(receipt.time);
  expect(Date.parse(receipt.time)).toBeGreaterThanOrEqual(before);
  expect(Date.parse(receipt.time)).toBeLessThanOrEqual(Date.now());
  expect(await listStock()).toEqual({ [productId]: 1.25 });
});

test("the list shows each Product's own Stock, and zero for one without Movements", async () => {
  const tea = await createProduct("kg");
  const cups = await createProduct("pcs");
  const ribbon = await createProduct("m");

  await recordReceipt(tea, { quantity: 2.5 });
  await recordReceipt(cups, { quantity: 10 });
  await recordReceipt(cups, { quantity: 5 });

  expect(await listStock()).toEqual({ [tea]: 2.5, [cups]: 15, [ribbon]: 0 });
});

test("fractional quantities are summed exactly", async () => {
  const productId = await createProduct("kg");

  await recordReceipt(productId, { quantity: 0.1 });
  await recordReceipt(productId, { quantity: 0.2 });

  expect(await listStock()).toEqual({ [productId]: 0.3 });
});

test("the author is the logged-in Employee and the time is the server's, whatever the request says", async () => {
  const boris = await createEmployee(context.db, "boris", PASSWORD);
  const productId = await createProduct("pcs");
  const before = Date.now();

  const response = await recordReceipt(productId, {
    quantity: 1,
    id: 999,
    type: "write-off",
    time: "2020-01-01T00:00:00.000Z",
    recordedAt: 0,
    author: boris,
    employeeId: boris.id,
  });

  expect(response.statusCode).toBe(201);
  const receipt = response.json();
  expect(receipt.id).not.toBe(999);
  expect(receipt.type).toBe("receipt");
  expect(receipt.author).toEqual({ id: anna.id, username: "anna" });
  expect(Date.parse(receipt.time)).toBeGreaterThanOrEqual(before);
});

test.each([
  ["pcs", 1],
  ["pcs", 1_000_000],
  ["kg", 0.001],
  ["kg", 1.005],
  ["kg", 999_999.999],
  ["l", 0.125],
  ["m", 1_000_000],
])("a Receipt in %s with the quantity %d is recorded exactly", async (unit, quantity) => {
  const productId = await createProduct(unit);

  const response = await recordReceipt(productId, { quantity });

  expect(response.statusCode).toBe(201);
  expect(response.json().quantity).toBe(quantity);
  expect(await listStock()).toEqual({ [productId]: quantity });
});

test.each([
  ["no note", {}, null],
  ["the note null", { note: null }, null],
  ["a note of 500 characters", { note: "я".repeat(500) }, "я".repeat(500)],
  ["a note of 500 emoji", { note: "🍵".repeat(500) }, "🍵".repeat(500)],
])("a Receipt with %s is recorded", async (_description, fields, note) => {
  const productId = await createProduct("pcs");

  const response = await recordReceipt(productId, { quantity: 1, ...fields });

  expect(response.statusCode).toBe(201);
  expect(response.json().note).toBe(note);
  expect(await listStock()).toEqual({ [productId]: 1 });
});

test.each([
  ["no quantity", "kg", {}],
  ["the quantity null", "kg", { quantity: null }],
  ["a quantity that is a string", "kg", { quantity: "1" }],
  ["the quantity 0", "kg", { quantity: 0 }],
  ["a negative quantity", "kg", { quantity: -1 }],
  ["a quantity slightly above 1,000,000", "kg", { quantity: 1_000_000.001 }],
  ["a whole quantity above 1,000,000", "pcs", { quantity: 1_000_001 }],
  ["a fractional quantity in pcs", "pcs", { quantity: 1.5 }],
  ["four decimal places in kg", "kg", { quantity: 1.0001 }],
  ["four decimal places in l", "l", { quantity: 0.0005 }],
  ["four decimal places in m", "m", { quantity: 999_999.9999 }],
  ["a note of 501 characters", "kg", { quantity: 1, note: "x".repeat(501) }],
  ["a note that isn't a string", "kg", { quantity: 1, note: 1 }],
  ["an array instead of an object", "kg", [{ quantity: 1 }]],
])("a Receipt with %s gets 400 and isn't recorded", async (_description, unit, fields) => {
  const productId = await createProduct(unit);

  const response = await recordReceipt(productId, fields);

  expect(response.statusCode).toBe(400);
  expect(await listStock()).toEqual({ [productId]: 0 });
});

test("a Receipt without a JSON object in the body gets 400 and isn't recorded", async () => {
  const productId = await createProduct("kg");
  const request = { method: "POST", url: `/products/${productId}/receipts` } as const;
  const headers = { cookie, "content-type": "application/json" };

  for (const payload of ["{", "", "null", '{"quantity":1e999}']) {
    const response = await context.app.inject({ ...request, headers, payload });
    expect(response.statusCode).toBe(400);
  }
  const withoutBody = await context.app.inject({ ...request, headers: { cookie } });
  expect(withoutBody.statusCode).toBe(400);
  expect(await listStock()).toEqual({ [productId]: 0 });
});

test("a Receipt for an unknown Product gets 404 and isn't recorded", async () => {
  const productId = await createProduct("kg");
  const malformed = [`${productId}.0`, `0${productId}`, `%20${productId}`, `0x${productId}`];

  for (const id of [productId + 1, 0, -1, "abc", "9".repeat(50), ...malformed]) {
    const response = await recordReceipt(id, { quantity: 1 });
    expect(response.statusCode, `id ${id}`).toBe(404);
  }
  expect(await listStock()).toEqual({ [productId]: 0 });
});

test("a Receipt without a valid Session gets 401 and isn't recorded", async () => {
  const productId = await createProduct("kg");
  const url = `/products/${productId}/receipts`;

  expect((await post(context.app, url, { quantity: 1 })).statusCode).toBe(401);
  expect((await post(context.app, url, { quantity: 1 }, "session=unknown")).statusCode).toBe(401);

  expect(await listStock()).toEqual({ [productId]: 0 });
});
