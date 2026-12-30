import { and, eq, ne, sql } from "drizzle-orm";
import type { Database, Transaction } from "./db/client.ts";
import { movements, products, UNITS } from "./db/schema.ts";
import { parseId } from "./ids.ts";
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

/** Has only the fields to change. Get it from `parseProductChanges`. */
export type ProductChanges = Partial<ProductFields>;

export interface Product extends ProductFields {
  id: number;
}

export interface ProductWithStock extends Product {
  stock: number;
}

export type UpdateProductResult =
  | { updated: true; product: ProductWithStock }
  | { updated: false; reason: "sku-taken" | "has-movements" };

/** Receipts minus Write-offs. It is zero without Movements, even in a left join. */
const stockSum = sql<number>`coalesce(sum(
  case ${movements.type}
    when 'receipt' then ${movements.quantityThousandths}
    when 'write-off' then -${movements.quantityThousandths}
  end
), 0)`;

/** Compares names in the application because SQLite ignores letter case only in Latin letters. */
const nameCollator = new Intl.Collator("en");

/**
 * Trims the name and turns the SKU into upper case.
 * Returns `undefined` if any field is missing or breaks its rules.
 */
export function parseProductFields(body: unknown): ProductFields | undefined {
  const fields = parseProductChanges(body);
  if (!fields) return undefined;
  const { name, sku, unit } = fields;
  if (name === undefined || sku === undefined || unit === undefined) return undefined;
  return { name, sku, unit };
}

/**
 * Trims the name and turns the SKU into upper case, if they are present.
 * Returns `undefined` if any field that is present breaks its rules.
 */
export function parseProductChanges(body: unknown): ProductChanges | undefined {
  if (typeof body !== "object" || body === null || Array.isArray(body)) return undefined;
  const { name, sku, unit } = body as Record<string, unknown>;
  const changes: ProductChanges = {};
  if (name !== undefined) {
    if (typeof name !== "string") return undefined;
    const trimmedName = name.trim();
    if (!isValidName(trimmedName)) return undefined;
    changes.name = trimmedName;
  }
  if (sku !== undefined) {
    if (typeof sku !== "string" || !isValidSku(sku)) return undefined;
    changes.sku = sku.toUpperCase();
  }
  if (unit !== undefined) {
    if (!isUnit(unit)) return undefined;
    changes.unit = unit;
  }
  return changes;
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

/** Changes only the given fields, or nothing at all if one of them can't be changed. */
export function updateProduct(
  db: Database,
  product: Product,
  changes: ProductChanges,
): UpdateProductResult {
  const { name, sku, unit } = { ...product, ...changes };
  return db.transaction(
    (tx) => {
      if (isSkuTaken(tx, sku, product)) return { updated: false, reason: "sku-taken" };
      if (unit !== product.unit && hasMovements(tx, product)) {
        return { updated: false, reason: "has-movements" };
      }
      tx.update(products).set({ name, sku, unit }).where(eq(products.id, product.id)).run();
      const stock = getStock(tx, product);
      return { updated: true, product: { id: product.id, name, sku, unit, stock } };
    },
    // Takes the write lock before the checks, so that they still hold when the change is made.
    { behavior: "immediate" },
  );
}

/** Takes the id as it is in the URL. Returns `undefined` if no Product has it. */
export function findProduct(db: Database, id: string): Product | undefined {
  const productId = parseId(id);
  if (productId === undefined) return undefined;
  return db.select().from(products).where(eq(products.id, productId)).get();
}

/**
 * Returns all Products with their Stock, ordered by name.
 * Those that share a name are in the order of creation.
 */
export function listProducts(db: Database): ProductWithStock[] {
  const rows = db
    .select({ product: products, stockThousandths: stockSum })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id)
    .orderBy(products.id)
    .all();
  const all = rows.map(({ product, stockThousandths }) => ({
    ...product,
    stock: fromThousandths(stockThousandths),
  }));
  return all.sort((a, b) => nameCollator.compare(a.name, b.name));
}

/** Returns the Product's Stock in its unit. */
export function getStock(db: Database | Transaction, product: Product): number {
  const row = db
    .select({ stockThousandths: stockSum })
    .from(movements)
    .where(eq(movements.productId, product.id))
    .get();
  // Drizzle's types don't say so, but a sum always returns a row.
  return fromThousandths(row?.stockThousandths ?? 0);
}

/** Tells whether a Product other than the given one has the SKU. */
function isSkuTaken(db: Transaction, sku: string, product: Product): boolean {
  const other = db
    .select({ id: products.id })
    .from(products)
    .where(and(eq(products.sku, sku), ne(products.id, product.id)))
    .get();
  return other !== undefined;
}

function hasMovements(db: Transaction, product: Product): boolean {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.productId, product.id))
    .limit(1)
    .get();
  return movement !== undefined;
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
