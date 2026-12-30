import { beforeEach, expect, test } from "vitest";
import { createEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, post, useTestApp } from "./support.ts";

const context = useTestApp();
let cookie: string;

beforeEach(async () => {
  await createEmployee(context.db, "anna", PASSWORD);
  cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));
});

function createProduct(fields: object) {
  return post(context.app, "/products", fields, cookie);
}

async function listProducts() {
  const response = await get(context.app, "/products", cookie);
  expect(response.statusCode).toBe(200);
  return response.json();
}

test("an Employee creates a Product and sees it in the list", async () => {
  expect(await listProducts()).toEqual([]);

  const created = await createProduct({ name: "Green tea", sku: "TEA-1", unit: "kg" });

  expect(created.statusCode).toBe(201);
  expect(created.json()).toEqual({
    id: expect.any(Number),
    name: "Green tea",
    sku: "TEA-1",
    unit: "kg",
    minimumStock: null,
    stock: 0,
    needsReorder: false,
  });
  expect(await listProducts()).toEqual([created.json()]);
});

test("Products are listed by name, whatever its letter case or alphabet", async () => {
  for (const [index, name] of ["яблоки", "banana", "Ёлка", "Apple", "Жук", "cherry"].entries()) {
    await createProduct({ name, sku: `SKU-${index}`, unit: "pcs" });
  }

  const names = (await listProducts()).map((product: { name: string }) => product.name);

  expect(names).toEqual(["Apple", "banana", "cherry", "Ёлка", "Жук", "яблоки"]);
});

test("two Products may share a name, and are listed in the order they were created", async () => {
  const first = await createProduct({ name: "Green tea", sku: "TEA-2", unit: "kg" });
  const second = await createProduct({ name: "Green tea", sku: "TEA-1", unit: "pcs" });

  expect(second.statusCode).toBe(201);
  expect(await listProducts()).toEqual([first.json(), second.json()]);
});

test("the SKU is stored and returned in upper case", async () => {
  const created = await createProduct({ name: "Green tea", sku: "tea-1.a_b/c", unit: "kg" });

  expect(created.json().sku).toBe("TEA-1.A_B/C");
  expect(await listProducts()).toEqual([created.json()]);
});

test("an SKU that is taken in any letter case gets 409, and the Product that has it is unchanged", async () => {
  const first = await createProduct({ name: "Green tea", sku: "Tea-1", unit: "kg" });

  for (const sku of ["Tea-1", "tea-1", "TEA-1"]) {
    const second = await createProduct({ name: "Black tea", sku, unit: "pcs" });

    expect(second.statusCode).toBe(409);
    expect(second.json()).toEqual({
      error: "Conflict",
      message: 'SKU "TEA-1" is already taken',
    });
  }
  expect(await listProducts()).toEqual([first.json()]);
});

test("the name is trimmed", async () => {
  const created = await createProduct({ name: " \tGreen tea\n ", sku: "TEA-1", unit: "kg" });

  expect(created.json().name).toBe("Green tea");
  expect(await listProducts()).toEqual([created.json()]);
});

const valid = { name: "Green tea", sku: "TEA-1", unit: "kg" };

test.each([
  ["a name of 1 character", { ...valid, name: "x" }],
  ["a name of 200 characters", { ...valid, name: "я".repeat(200) }],
  ["a name of 200 emoji", { ...valid, name: "🍵".repeat(200) }],
  [
    "a name of 200 characters without the spaces around it",
    { ...valid, name: ` ${"x".repeat(200)} ` },
  ],
  ["an SKU of 1 character", { ...valid, sku: "-" }],
  ["an SKU of 64 characters", { ...valid, sku: "A".repeat(64) }],
  ["the unit pcs", { ...valid, unit: "pcs" }],
  ["the unit kg", { ...valid, unit: "kg" }],
  ["the unit l", { ...valid, unit: "l" }],
  ["the unit m", { ...valid, unit: "m" }],
])("a Product with %s is created", async (_description, fields) => {
  const created = await createProduct(fields);

  expect(created.statusCode).toBe(201);
  expect(await listProducts()).toEqual([created.json()]);
});

test.each([
  ["no name", { sku: "TEA-1", unit: "kg" }],
  ["an empty name", { ...valid, name: "" }],
  ["a name of spaces only", { ...valid, name: " \t\n" }],
  ["a name of 201 characters", { ...valid, name: "x".repeat(201) }],
  ["a name that isn't a string", { ...valid, name: 1 }],
  ["no SKU", { name: "Green tea", unit: "kg" }],
  ["an empty SKU", { ...valid, sku: "" }],
  ["an SKU of 65 characters", { ...valid, sku: "A".repeat(65) }],
  ["an SKU with a space", { ...valid, sku: "TEA 1" }],
  ["an SKU with a line break at the end", { ...valid, sku: "TEA-1\n" }],
  ["an SKU with a forbidden character", { ...valid, sku: "TEA#1" }],
  ["an SKU with a Cyrillic letter", { ...valid, sku: "ТEA-1" }],
  // The long s, which becomes a Latin "S" in upper case.
  ["an SKU with a letter that only becomes valid in upper case", { ...valid, sku: "\u017F-1" }],
  ["an SKU that isn't a string", { ...valid, sku: 1 }],
  ["no unit", { name: "Green tea", sku: "TEA-1" }],
  ["an unknown unit", { ...valid, unit: "box" }],
  ["a unit in upper case", { ...valid, unit: "KG" }],
  ["a unit that isn't a string", { ...valid, unit: ["kg"] }],
  ["an array instead of an object", [valid]],
])("POST /products with %s returns 400 and creates nothing", async (_description, fields) => {
  const response = await createProduct(fields);

  expect(response.statusCode).toBe(400);
  expect(await listProducts()).toEqual([]);
});

test.each(["{", "", "null"])("POST /products with the body %j returns 400", async (payload) => {
  const headers = { cookie, "content-type": "application/json" };
  const response = await context.app.inject({ method: "POST", url: "/products", headers, payload });

  expect(response.statusCode).toBe(400);
});

test("POST /products without a body returns 400", async () => {
  const headers = { cookie };
  const response = await context.app.inject({ method: "POST", url: "/products", headers });

  expect(response.statusCode).toBe(400);
});

test("both routes return 401 without a valid Session, and nothing is created", async () => {
  expect((await post(context.app, "/products", valid)).statusCode).toBe(401);
  expect((await post(context.app, "/products", valid, "session=unknown")).statusCode).toBe(401);
  expect((await get(context.app, "/products")).statusCode).toBe(401);
  expect((await get(context.app, "/products", "session=unknown")).statusCode).toBe(401);

  expect(await listProducts()).toEqual([]);
});
