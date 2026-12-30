import { eq, sum } from "drizzle-orm";
import type { Database } from "./db/client.ts";
import { movements, products, UNITS } from "./db/schema.ts";
import { fromThousandths } from "./quantities.ts";
import { characterCount } from "./text.ts";

export type Unit = (typeof UNITS)[number];

/** Fields that follow the rules. Get them from `parseProductFields`. */
export interface ProductFields {
  name: string;
  /** Always in upper case. */
  sku: string;
  unit: Unit;
}

export interface Product extends ProductFields {
  id: number;
}

export interface ProductWithStock extends Product {
  stock: number;
}

/** Compares names in the application because SQLite ignores letter case only in Latin letters. */
const nameCollator = new Intl.Collator("en");

/**
 * Trims the name and turns the SKU into upper case.
 * Returns `undefined` if any field is missing or breaks its rules.
 */
export function parseProductFields(body: unknown): ProductFields | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const { name, sku, unit } = body as Record<string, unknown>;
  if (typeof name !== "string" || typeof sku !== "string") return undefined;
  const trimmedName = name.trim();
  if (!isValidName(trimmedName) || !isValidSku(sku) || !isUnit(unit)) return undefined;
  return { name: trimmedName, sku: sku.toUpperCase(), unit };
}

/** Returns `undefined` and creates nothing if the SKU is already taken. */
export function createProduct(db: Database, fields: ProductFields): ProductWithStock | undefined {
  const product = db
    .insert(products)
    .values(fields)
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get();
  // Drizzle's types don't say so, but nothing is returned when the insert is skipped.
  return product && { ...product, stock: 0 };
}

/** Takes the id as it is in the URL. Returns `undefined` if no Product has it. */
export function findProduct(db: Database, id: string): Product | undefined {
  // `Number` also accepts other forms, such as "0x1" and "1.0".
  if (!/^[1-9][0-9]*$/.test(id)) return undefined;
  return db
    .select()
    .from(products)
    .where(eq(products.id, Number(id)))
    .get();
}

/**
 * Returns all Products with their Stock, ordered by name.
 * Those that share a name are in the order of creation.
 */
export function listProducts(db: Database): ProductWithStock[] {
  const rows = db
    .select({ product: products, stockThousandths: sum(movements.quantityThousandths) })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id)
    .orderBy(products.id)
    .all();
  const all = rows.map(({ product, stockThousandths }) => ({
    ...product,
    // The sum is `null` for a Product without Movements.
    stock: fromThousandths(Number(stockThousandths ?? 0)),
  }));
  return all.sort((a, b) => nameCollator.compare(a.name, b.name));
}

function isValidName(name: string): boolean {
  const length = characterCount(name);
  return length >= 1 && length <= 200;
}

/** Checks the SKU as entered: upper case turns some other characters into Latin letters. */
function isValidSku(sku: string): boolean {
  return /^[A-Za-z0-9._/-]{1,64}$/.test(sku);
}

function isUnit(value: unknown): value is Unit {
  return UNITS.some((unit) => unit === value);
}
