import { beforeEach, expect, test } from "vitest";
import { createEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, patch, post, useTestApp } from "./support.ts";

const context = useTestApp();
let cookie: string;

const greenTea = { name: "Green tea", sku: "TEA-1", unit: "kg" };
const blackTea = { name: "Black tea", sku: "TEA-2", unit: "pcs" };
const withoutMinimumStock = { minimumStock: null, needsReorder: false };

beforeEach(async () => {
  await createEmployee(context.db, "anna", PASSWORD);
  cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));
});

async function createProduct(fields: object): Promise<number> {
  const response = await post(context.app, "/products", fields, cookie);
  expect(response.statusCode).toBe(201);
  return response.json().id;
}

async function recordReceipt(productId: number, quantity: number) {
  const url = `/products/${productId}/receipts`;
  expect((await post(context.app, url, { quantity }, cookie)).statusCode).toBe(201);
}

function editProduct(productId: number | string, changes: object) {
  return patch(context.app, `/products/${productId}`, changes, cookie);
}

async function listProducts() {
  const response = await get(context.app, "/products", cookie);
  expect(response.statusCode).toBe(200);
  return response.json();
}

test.each([
  ["the name", { name: "White tea" }],
  ["the SKU", { sku: "TEA-9" }],
  ["the unit", { unit: "l" }],
  ["all the fields", { name: "White tea", sku: "TEA-9", unit: "l" }],
  ["nothing", {}],
])(
  "an Employee changes %s of a Product, and the rest stays the same",
  async (_description, changes) => {
    const other = await createProduct(blackTea);
    const id = await createProduct(greenTea);

    const response = await editProduct(id, changes);

    expect(response.statusCode).toBe(200);
    const expected = { id, ...greenTea, ...changes, stock: 0, ...withoutMinimumStock };
    expect(response.json()).toEqual(expected);
    expect(await listProducts()).toEqual([
      { id: other, ...blackTea, stock: 0, ...withoutMinimumStock },
      expected,
    ]);
  },
);

test("the name is trimmed and the SKU is turned into upper case", async () => {
  const id = await createProduct(greenTea);

  const response = await editProduct(id, { name: " White tea\n", sku: "tea-9" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ name: "White tea", sku: "TEA-9" });
  expect(await listProducts()).toEqual([response.json()]);
});

test.each([
  ["an empty name", { name: "" }],
  ["a name of spaces only", { name: " \t\n" }],
  ["a name of 201 characters", { name: "x".repeat(201) }],
  ["the name null", { name: null }],
  ["an empty SKU", { sku: "" }],
  ["an SKU of 65 characters", { sku: "A".repeat(65) }],
  ["an SKU with a Cyrillic letter", { sku: "ТEA-9" }],
  ["the SKU null", { sku: null }],
  ["an unknown unit", { unit: "box" }],
  ["the unit null", { unit: null }],
  ["a valid name and an invalid SKU", { name: "White tea", sku: "TEA 9" }],
  ["a valid name and an invalid unit", { name: "White tea", unit: "KG" }],
  ["an array instead of an object", [{ name: "White tea" }]],
  ["an empty array", []],
])("a change with %s gets 400 and changes nothing", async (_description, changes) => {
  const id = await createProduct(greenTea);

  const response = await editProduct(id, changes);

  expect(response.statusCode).toBe(400);
  expect(await listProducts()).toEqual([{ id, ...greenTea, stock: 0, ...withoutMinimumStock }]);
});

test.each(["{", "", "null"])("a change with the body %j gets 400", async (payload) => {
  const id = await createProduct(greenTea);
  const headers = { cookie, "content-type": "application/json" };

  const url = `/products/${id}`;
  const response = await context.app.inject({ method: "PATCH", url, headers, payload });

  expect(response.statusCode).toBe(400);
});

test("a change without a body gets 400", async () => {
  const url = `/products/${await createProduct(greenTea)}`;

  const response = await context.app.inject({ method: "PATCH", url, headers: { cookie } });

  expect(response.statusCode).toBe(400);
});

test("an SKU that another Product has, in any letter case, gets 409 and changes nothing", async () => {
  await createProduct(blackTea);
  const id = await createProduct(greenTea);
  const before = await listProducts();

  for (const sku of ["TEA-2", "tea-2"]) {
    const response = await editProduct(id, { name: "White tea", sku, unit: "l" });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toEqual({
      error: "Conflict",
      message: 'SKU "TEA-2" is already taken',
    });
  }
  expect(await listProducts()).toEqual(before);
});

test("a Product can be sent its own SKU in any letter case", async () => {
  const id = await createProduct(greenTea);

  for (const sku of ["TEA-1", "tea-1"]) {
    const response = await editProduct(id, { name: "White tea", sku });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      id,
      ...greenTea,
      name: "White tea",
      stock: 0,
      ...withoutMinimumStock,
    });
  }
});

test("the unit of a Product with Movements can't be changed: it gets 409 and nothing changes", async () => {
  const id = await createProduct(greenTea);
  await recordReceipt(id, 1.5);
  const before = await listProducts();

  const response = await editProduct(id, { name: "White tea", sku: "TEA-9", unit: "l" });

  expect(response.statusCode).toBe(409);
  expect(response.json()).toEqual({
    error: "Conflict",
    message: "The unit can't be changed because the Product has Movements",
  });
  expect(await listProducts()).toEqual(before);
});

test("the unit can't be changed even when Movements add up to zero Stock", async () => {
  const id = await createProduct(greenTea);
  await recordReceipt(id, 1);
  const url = `/products/${id}/write-offs`;
  expect((await post(context.app, url, { quantity: 1 }, cookie)).statusCode).toBe(201);

  expect((await editProduct(id, { unit: "l" })).statusCode).toBe(409);
});

test("the name and the SKU of a Product with Movements can be changed, along with its current unit", async () => {
  const id = await createProduct(greenTea);
  await recordReceipt(id, 1.5);

  const response = await editProduct(id, { name: "White tea", sku: "TEA-9", unit: "kg" });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    id,
    name: "White tea",
    sku: "TEA-9",
    unit: "kg",
    stock: 1.5,
    ...withoutMinimumStock,
  });
  expect(await listProducts()).toEqual([response.json()]);
});

test("another Product's Movements don't prevent a change of the unit", async () => {
  await recordReceipt(await createProduct(blackTea), 1);
  const id = await createProduct(greenTea);

  const response = await editProduct(id, { unit: "l" });

  expect(response.statusCode).toBe(200);
  expect(response.json().unit).toBe("l");
});

test("an unknown Product gets 404", async () => {
  const id = await createProduct(greenTea);

  for (const unknown of [id + 1, 0, "abc", `${id}.0`]) {
    const response = await editProduct(unknown, { name: "White tea" });
    expect(response.statusCode, `id ${unknown}`).toBe(404);
  }
  expect(await listProducts()).toEqual([{ id, ...greenTea, stock: 0, ...withoutMinimumStock }]);
});

test("a change without a valid Session gets 401 and isn't made", async () => {
  const id = await createProduct(greenTea);
  const url = `/products/${id}`;
  const changes = { name: "White tea" };

  expect((await patch(context.app, url, changes)).statusCode).toBe(401);
  expect((await patch(context.app, url, changes, "session=unknown")).statusCode).toBe(401);

  expect(await listProducts()).toEqual([{ id, ...greenTea, stock: 0, ...withoutMinimumStock }]);
});
