import type { Database } from "./db/client.ts";
import { products, UNITS } from "./db/schema.ts";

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
export function createProduct(db: Database, fields: ProductFields): Product | undefined {
  return db
    .insert(products)
    .values(fields)
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get();
}

/** Returns all Products ordered by name. Those that share a name are in the order of creation. */
export function listProducts(db: Database): Product[] {
  const all = db.select().from(products).orderBy(products.id).all();
  return all.sort((a, b) => nameCollator.compare(a.name, b.name));
}

function isValidName(name: string): boolean {
  // Counts characters outside the Basic Multilingual Plane, such as emoji, once and not twice.
  const length = [...name].length;
  return length >= 1 && length <= 200;
}

/** Checks the SKU as entered: upper case turns some other characters into Latin letters. */
function isValidSku(sku: string): boolean {
  return /^[A-Za-z0-9._/-]{1,64}$/.test(sku);
}

function isUnit(value: unknown): value is Unit {
  return UNITS.some((unit) => unit === value);
}
