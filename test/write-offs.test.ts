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

/** Creates a Product with the unit in its SKU, records a Receipt of the Stock and returns its id. */
async function createProductWithStock(unit: string, stock: number): Promise<number> {
  const fields = { name: `Product in ${unit}`, sku: `SKU-${unit}`, unit };
  const product = await post(context.app, "/products", fields, cookie);
  expect(product.statusCode).toBe(201);
  const { id } = product.json();
  const receipt = await post(context.app, `/products/${id}/receipts`, { quantity: stock }, cookie);
  expect(receipt.statusCode).toBe(201);
  return id;
}

function recordWriteOff(productId: number | string, fields: object) {
  return post(context.app, `/products/${productId}/write-offs`, fields, cookie);
}

/** Returns the Stock of every Product by its id. */
async function listStock(): Promise<Record<number, number>> {
  const response = await get(context.app, "/products", cookie);
  expect(response.statusCode).toBe(200);
  const products: { id: number; stock: number }[] = response.json();
  return Object.fromEntries(products.map(({ id, stock }) => [id, stock]));
}

async function getHistory(productId: number) {
  const response = await get(context.app, `/products/${productId}/movements`, cookie);
  expect(response.statusCode).toBe(200);
  return response.json();
}

test("an Employee records a Write-off, and the Product's Stock falls by its quantity", async () => {
  const productId = await createProductWithStock("kg", 3);
  const otherProductId = await createProductWithStock("m", 5);
  const before = Date.now();

  const response = await recordWriteOff(productId, { quantity: 1.25, note: "Sold" });

  expect(response.statusCode).toBe(201);
  const writeOff = response.json();
  expect(writeOff).toEqual({
    id: expect.any(Number),
    type: "write-off",
    quantity: 1.25,
    note: "Sold",
    time: expect.any(String),
    author: { id: anna.id, username: "anna" },
  });
  expect(new Date(writeOff.time).toISOString()).toBe(writeOff.time);
  expect(Date.parse(writeOff.time)).toBeGreaterThanOrEqual(before);
  expect(Date.parse(writeOff.time)).toBeLessThanOrEqual(Date.now());
  expect(await listStock()).toEqual({ [productId]: 1.75, [otherProductId]: 5 });
  const history = await getHistory(productId);
  expect(history).toHaveLength(2);
  expect(history[0]).toEqual(writeOff);
});

test("a Write-off that exceeds the Stock gets 409 with the available Stock and leaves no trace", async () => {
  const productId = await createProductWithStock("kg", 2.5);
  // Another Product's Stock must not count.
  await createProductWithStock("m", 100);
  await recordWriteOff(productId, { quantity: 1 });
  const historyBefore = await getHistory(productId);
  const stockBefore = await listStock();

  const response = await recordWriteOff(productId, { quantity: 1.501 });

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({
    error: "Conflict",
    message: "The Write-off exceeds the Stock",
    availableStock: 1.5,
  });
  expect(await listStock()).toEqual(stockBefore);
  expect(await getHistory(productId)).toEqual(historyBefore);
});

test("a Write-off of the entire Stock leaves it at exactly zero", async () => {
  const productId = await createProductWithStock("kg", 0.1);
  await post(context.app, `/products/${productId}/receipts`, { quantity: 0.2 }, cookie);

  const response = await recordWriteOff(productId, { quantity: 0.3 });

  expect(response.statusCode).toBe(201);
  expect(await listStock()).toEqual({ [productId]: 0 });
  const next = await recordWriteOff(productId, { quantity: 0.001 });
  expect(next.statusCode).toBe(409);
  expect(next.json().availableStock).toBe(0);
});

test("when Write-offs sent together exceed the Stock, only those that fit are recorded", async () => {
  const productId = await createProductWithStock("pcs", 10);

  const responses = await Promise.all(
    Array.from({ length: 5 }, () => recordWriteOff(productId, { quantity: 3 })),
  );

  const statusCodes = responses.map(({ statusCode }) => statusCode);
  expect(statusCodes.sort()).toEqual([201, 201, 201, 409, 409]);
  expect(await listStock()).toEqual({ [productId]: 1 });
  const history: { type: string }[] = await getHistory(productId);
  expect(history.filter(({ type }) => type === "write-off")).toHaveLength(3);
});

test.each([
  ["no quantity", "kg", {}],
  ["the quantity 0", "kg", { quantity: 0 }],
  ["a negative quantity", "kg", { quantity: -1 }],
  ["a quantity above 1,000,000", "kg", { quantity: 1_000_000.001 }],
  ["a fractional quantity in pcs", "pcs", { quantity: 1.5 }],
  ["four decimal places in kg", "kg", { quantity: 1.0001 }],
  ["a note of 501 characters", "kg", { quantity: 1, note: "x".repeat(501) }],
])("a Write-off with %s gets 400 and isn't recorded", async (_description, unit, fields) => {
  const productId = await createProductWithStock(unit, 5);

  const response = await recordWriteOff(productId, fields);

  expect(response.statusCode).toBe(400);
  expect(await listStock()).toEqual({ [productId]: 5 });
});

test("a Write-off without a note is recorded", async () => {
  const productId = await createProductWithStock("pcs", 5);

  const response = await recordWriteOff(productId, { quantity: 1 });

  expect(response.statusCode).toBe(201);
  expect(response.json().note).toBeNull();
});

test("a Write-off for an unknown Product gets 404 and isn't recorded", async () => {
  const productId = await createProductWithStock("kg", 5);

  for (const id of [productId + 1, 0, "abc", `${productId}.0`]) {
    const response = await recordWriteOff(id, { quantity: 1 });
    expect(response.statusCode, `id ${id}`).toBe(404);
  }
  expect(await listStock()).toEqual({ [productId]: 5 });
});

test("a Write-off without a valid Session gets 401 and isn't recorded", async () => {
  const productId = await createProductWithStock("kg", 5);
  const url = `/products/${productId}/write-offs`;

  expect((await post(context.app, url, { quantity: 1 })).statusCode).toBe(401);
  expect((await post(context.app, url, { quantity: 1 }, "session=unknown")).statusCode).toBe(401);

  expect(await listStock()).toEqual({ [productId]: 5 });
});
