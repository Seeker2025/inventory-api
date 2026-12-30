import { beforeEach, expect, test } from "vitest";
import { createEmployee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, patch, post, useTestApp } from "./support.ts";

const context = useTestApp();
let cookie: string;

const greenTea = { name: "Green tea", sku: "TEA-1", unit: "kg" };

beforeEach(async () => {
  await createEmployee(context.db, "anna", PASSWORD);
  cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));
});

function createProduct(fields: object) {
  return post(context.app, "/products", fields, cookie);
}

function editProduct(productId: number, changes: object) {
  return patch(context.app, `/products/${productId}`, changes, cookie);
}

async function recordMovement(
  productId: number,
  type: "receipts" | "write-offs",
  quantity: number,
) {
  const url = `/products/${productId}/${type}`;
  expect((await post(context.app, url, { quantity }, cookie)).statusCode).toBe(201);
}

async function listProducts() {
  const response = await get(context.app, "/products", cookie);
  expect(response.statusCode).toBe(200);
  return response.json();
}

test("a Product is created with a Minimum Stock, which the list shows", async () => {
  const created = await createProduct({ ...greenTea, minimumStock: 1.25 });

  expect(created.statusCode).toBe(201);
  expect(created.json().minimumStock).toBe(1.25);
  expect(await listProducts()).toEqual([created.json()]);
});

test.each([
  ["no Minimum Stock", {}],
  ["the Minimum Stock null", { minimumStock: null }],
])("a Product created with %s has none and isn't marked", async (_description, fields) => {
  const created = await createProduct({ ...greenTea, ...fields });

  expect(created.statusCode).toBe(201);
  expect(created.json()).toMatchObject({ minimumStock: null, needsReorder: false });
  expect(await listProducts()).toEqual([created.json()]);
});

test("a Product is marked for reorder only while its Stock is below the Minimum Stock", async () => {
  const { id } = (await createProduct(greenTea)).json();
  const isMarked = async () => (await listProducts())[0].needsReorder;

  const response = await editProduct(id, { minimumStock: 0.3 });
  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual({
    id,
    ...greenTea,
    minimumStock: 0.3,
    stock: 0,
    needsReorder: true,
  });
  expect(await listProducts()).toEqual([response.json()]);

  await recordMovement(id, "receipts", 0.1);
  await recordMovement(id, "receipts", 0.199);
  expect(await isMarked()).toBe(true);
  await recordMovement(id, "receipts", 0.001);
  expect(await isMarked()).toBe(false);
  await recordMovement(id, "receipts", 1);
  expect(await isMarked()).toBe(false);
  await recordMovement(id, "write-offs", 1.001);
  expect(await isMarked()).toBe(true);
});

test("a Product created with a Minimum Stock is marked at once", async () => {
  const created = await createProduct({ ...greenTea, minimumStock: 0.001 });

  expect(created.json()).toMatchObject({ stock: 0, needsReorder: true });
});

test("a Product without a Minimum Stock isn't marked, even next to one that is", async () => {
  await createProduct({ ...greenTea, minimumStock: 1 });
  await createProduct({ name: "Honey", sku: "HONEY-1", unit: "l" });

  expect(await listProducts()).toMatchObject([
    { sku: "TEA-1", needsReorder: true },
    { sku: "HONEY-1", minimumStock: null, needsReorder: false },
  ]);
});

test("the Minimum Stock is changed, kept by other changes, and removed with null", async () => {
  const { id } = (await createProduct({ ...greenTea, minimumStock: 1 })).json();

  await editProduct(id, { minimumStock: 2.5 });
  expect(await listProducts()).toMatchObject([{ minimumStock: 2.5, needsReorder: true }]);

  await editProduct(id, { name: "White tea" });
  expect(await listProducts()).toMatchObject([{ name: "White tea", minimumStock: 2.5 }]);

  const removed = await editProduct(id, { minimumStock: null });
  expect(removed.statusCode).toBe(200);
  expect(removed.json()).toMatchObject({ minimumStock: null, needsReorder: false });
  expect(await listProducts()).toEqual([removed.json()]);
});

test("the Minimum Stock can be changed after the Product has Movements", async () => {
  const { id } = (await createProduct(greenTea)).json();
  await recordMovement(id, "receipts", 5);

  const response = await editProduct(id, { minimumStock: 5.001 });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ minimumStock: 5.001, stock: 5, needsReorder: true });
});

test.each([
  ["pcs", 1],
  ["pcs", 1_000_000],
  ["kg", 0.001],
  ["kg", 1.005],
  ["l", 999_999.999],
  ["m", 1_000_000],
])("in %s the Minimum Stock %d is accepted", async (unit, minimumStock) => {
  const created = await createProduct({ ...greenTea, unit, minimumStock });
  expect(created.statusCode).toBe(201);
  expect(created.json().minimumStock).toBe(minimumStock);

  await editProduct(created.json().id, { minimumStock: null });
  const edited = await editProduct(created.json().id, { minimumStock });
  expect(edited.statusCode).toBe(200);
  expect(await listProducts()).toMatchObject([{ minimumStock }]);
});

test.each([
  ["kg", 0],
  ["kg", -1],
  ["kg", 1_000_000.001],
  ["pcs", 1_000_001],
  ["pcs", 1.5],
  ["kg", 1.0001],
  ["l", 0.0001],
  ["m", 2.0005],
  ["kg", "1"],
  ["kg", true],
  ["kg", [1]],
])("in %s the Minimum Stock %j gets 400 and nothing changes", async (unit, minimumStock) => {
  const refused = await createProduct({ ...greenTea, unit, minimumStock });
  expect(refused.statusCode).toBe(400);
  expect(await listProducts()).toEqual([]);

  const created = await createProduct({ ...greenTea, unit, minimumStock: 7 });
  const response = await editProduct(created.json().id, { name: "White tea", minimumStock });
  expect(response.statusCode).toBe(400);
  expect(await listProducts()).toEqual([created.json()]);
});

test("changing the unit to pcs with a fractional Minimum Stock gets 400 and nothing changes", async () => {
  const created = await createProduct({ ...greenTea, minimumStock: 1.5 });
  const { id } = created.json();

  expect((await editProduct(id, { unit: "pcs" })).statusCode).toBe(400);
  expect((await editProduct(id, { unit: "pcs", minimumStock: 2.5 })).statusCode).toBe(400);

  expect(await listProducts()).toEqual([created.json()]);
});

test.each([
  ["a whole Minimum Stock in the same request", 1.5, { minimumStock: 2 }, 2],
  ["the Minimum Stock null in the same request", 1.5, { minimumStock: null }, null],
  ["a Minimum Stock that is already whole", 3, {}, 3],
])("the unit is changed to pcs with %s", async (_description, minimumStock, changes, expected) => {
  const { id } = (await createProduct({ ...greenTea, minimumStock })).json();

  const response = await editProduct(id, { unit: "pcs", ...changes });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ unit: "pcs", minimumStock: expected });
  expect(await listProducts()).toEqual([response.json()]);
});

test("a fractional Minimum Stock is accepted along with a change from pcs to another unit", async () => {
  const { id } = (await createProduct({ ...greenTea, unit: "pcs", minimumStock: 1 })).json();

  const response = await editProduct(id, { unit: "kg", minimumStock: 1.5 });

  expect(response.statusCode).toBe(200);
  expect(response.json()).toMatchObject({ unit: "kg", minimumStock: 1.5 });
});
