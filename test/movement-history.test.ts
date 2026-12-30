import { beforeEach, expect, test } from "vitest";
import { createEmployee, deactivateEmployee, type Employee } from "../src/employees.ts";
import { cookieFrom, get, logIn, PASSWORD, post, useTestApp } from "./support.ts";

const context = useTestApp();
let anna: Employee;
let cookie: string;

beforeEach(async () => {
  anna = await createEmployee(context.db, "anna", PASSWORD);
  cookie = cookieFrom(await logIn(context.app, "anna", PASSWORD));
});

async function createProduct(sku: string): Promise<number> {
  const fields = { name: `Product ${sku}`, sku, unit: "kg" };
  const response = await post(context.app, "/products", fields, cookie);
  expect(response.statusCode).toBe(201);
  return response.json().id;
}

/** Returns the recorded Receipt as the API shows it. */
async function recordReceipt(productId: number, fields: object, authorCookie = cookie) {
  const url = `/products/${productId}/receipts`;
  const response = await post(context.app, url, fields, authorCookie);
  expect(response.statusCode).toBe(201);
  return response.json();
}

function getHistory(productId: number | string, query = "") {
  return get(context.app, `/products/${productId}/movements${query}`, cookie);
}

test("the history shows a Product's Movements, newest first, with who recorded each one", async () => {
  const boris = await createEmployee(context.db, "boris", PASSWORD);
  const borisCookie = cookieFrom(await logIn(context.app, "boris", PASSWORD));
  const productId = await createProduct("TEA");
  const first = await recordReceipt(productId, { quantity: 1.25, note: "From the market" });
  const second = await recordReceipt(productId, { quantity: 3 }, borisCookie);

  const response = await getHistory(productId);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual([
    {
      id: second.id,
      type: "receipt",
      quantity: 3,
      note: null,
      time: second.time,
      author: { id: boris.id, username: "boris" },
    },
    {
      id: first.id,
      type: "receipt",
      quantity: 1.25,
      note: "From the market",
      time: first.time,
      author: { id: anna.id, username: "anna" },
    },
  ]);
});

test("paging back with `before` reaches the whole history without gaps or repeats", async () => {
  const productId = await createProduct("TEA");
  const otherProductId = await createProduct("CUPS");
  const recorded: number[] = [];
  for (let quantity = 1; quantity <= 101; quantity++) {
    recorded.push((await recordReceipt(productId, { quantity })).id);
    // Another Product's Movements in between must not take up places on the pages.
    await recordReceipt(otherProductId, { quantity });
  }

  const pages: number[][] = [];
  let query = "";
  do {
    const response = await getHistory(productId, query);
    expect(response.statusCode).toBe(200);
    const ids = response.json().map(({ id }: { id: number }) => id);
    pages.push(ids);
    query = `?before=${ids.at(-1)}`;
  } while (pages.length < 4 && pages.at(-1)?.length);

  expect(pages.map((ids) => ids.length)).toEqual([50, 50, 1, 0]);
  expect(pages.flat()).toEqual(recorded.reverse());
});

test.each([
  "",
  "abc",
  "0",
  "-1",
  "1.5",
  "1.0",
  "01",
  "0x1",
  "%201",
  "1e3",
  "9".repeat(50),
  "2&before=1",
])("an invalid `before` gets 400: %j", async (before) => {
  const productId = await createProduct("TEA");
  await recordReceipt(productId, { quantity: 1 });

  const response = await getHistory(productId, `?before=${before}`);

  expect(response.statusCode).toBe(400);
});

test("a Product without Movements has an empty history, whatever other Products have", async () => {
  const productId = await createProduct("TEA");
  await recordReceipt(await createProduct("CUPS"), { quantity: 1 });

  const response = await getHistory(productId);

  expect(response.statusCode).toBe(200);
  expect(response.json()).toEqual([]);
});

test("the author is still shown after they are deactivated", async () => {
  await createEmployee(context.db, "boris", PASSWORD);
  const borisCookie = cookieFrom(await logIn(context.app, "boris", PASSWORD));
  const productId = await createProduct("TEA");
  const receipt = await recordReceipt(productId, { quantity: 1 }, borisCookie);

  deactivateEmployee(context.db, "boris");

  expect(receipt.author.username).toBe("boris");
  expect((await getHistory(productId)).json()).toEqual([receipt]);
});

test("the history of an unknown Product gets 404", async () => {
  const productId = await createProduct("TEA");

  for (const id of [productId + 1, 0, "abc", `${productId}.0`, "9".repeat(50)]) {
    expect((await getHistory(id)).statusCode, `id ${id}`).toBe(404);
  }
});

test("a request for the history without a valid Session gets 401", async () => {
  const productId = await createProduct("TEA");
  const url = `/products/${productId}/movements`;

  expect((await get(context.app, url)).statusCode).toBe(401);
  expect((await get(context.app, url, "session=unknown")).statusCode).toBe(401);
});
