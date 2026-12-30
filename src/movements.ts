import { and, desc, eq, lt } from "drizzle-orm";
import type { Database } from "./db/client.ts";
import { employees, movements } from "./db/schema.ts";
import type { Employee } from "./employees.ts";
import type { Product, Unit } from "./products.ts";
import { fromThousandths, isValidQuantity, toThousandths } from "./quantities.ts";
import { characterCount } from "./text.ts";

const HISTORY_PAGE_SIZE = 50;

/** Fields that follow the rules. Get them from `parseMovementFields`. */
export interface MovementFields {
  /** In the Product's unit. */
  quantity: number;
  note: string | null;
}

export interface Movement extends MovementFields {
  id: number;
  type: "receipt";
  /** When the Movement was recorded. */
  time: Date;
  /** The Employee who recorded the Movement. */
  author: Employee;
}

/** Returns `undefined` if any field breaks its rules, which for the quantity depend on the unit. */
export function parseMovementFields(body: unknown, unit: Unit): MovementFields | undefined {
  if (typeof body !== "object" || body === null) return undefined;
  const { quantity, note = null } = body as Record<string, unknown>;
  if (!isValidQuantity(quantity, unit) || !isValidNote(note)) return undefined;
  return { quantity, note };
}

/** The fields must have been parsed for the Product's unit. */
export function recordReceipt(
  db: Database,
  product: Product,
  { quantity, note }: MovementFields,
  author: Employee,
): Movement {
  const row = db
    .insert(movements)
    .values({
      productId: product.id,
      type: "receipt",
      quantityThousandths: toThousandths(quantity),
      note,
      recordedAt: new Date(),
      employeeId: author.id,
    })
    .returning()
    .get();
  return toMovement(row, author);
}

/**
 * Returns up to 50 of the Product's Movements, newest first.
 * With `before`, returns only the ones older than the Movement with that id.
 */
export function listMovements(db: Database, product: Product, before?: number): Movement[] {
  // Movements are never deleted, so a newer one always has a higher id.
  const isOlder = before === undefined ? undefined : lt(movements.id, before);
  return db
    .select({
      movement: movements,
      author: { id: employees.id, username: employees.username },
    })
    .from(movements)
    .innerJoin(employees, eq(employees.id, movements.employeeId))
    .where(and(eq(movements.productId, product.id), isOlder))
    .orderBy(desc(movements.id))
    .limit(HISTORY_PAGE_SIZE)
    .all()
    .map(({ movement, author }) => toMovement(movement, author));
}

function toMovement(row: typeof movements.$inferSelect, author: Employee): Movement {
  return {
    id: row.id,
    type: row.type,
    quantity: fromThousandths(row.quantityThousandths),
    note: row.note,
    time: row.recordedAt,
    author,
  };
}

function isValidNote(note: unknown): note is string | null {
  return note === null || (typeof note === "string" && characterCount(note) <= 500);
}
