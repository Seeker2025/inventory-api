import type { Database } from "./db/client.ts";
import { movements } from "./db/schema.ts";
import type { Employee } from "./employees.ts";
import type { Product, Unit } from "./products.ts";
import { fromThousandths, isValidQuantity, toThousandths } from "./quantities.ts";
import { characterCount } from "./text.ts";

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
