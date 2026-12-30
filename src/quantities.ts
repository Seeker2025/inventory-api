import type { Unit } from "./products.ts";

const MAX_QUANTITY = 1_000_000;

/** Pieces must be whole. Other units can have up to three decimal places. */
export function isValidQuantity(value: unknown, unit: Unit): value is number {
  if (typeof value !== "number" || !(value > 0 && value <= MAX_QUANTITY)) return false;
  // With more decimal places, the conversion to thousandths and back changes the number.
  return unit === "pcs" ? Number.isInteger(value) : fromThousandths(toThousandths(value)) === value;
}

/**
 * Quantities are stored in whole thousandths of the unit, because fractions such as 0.1 and 0.2
 * can't be summed exactly. Outside the database they are in the unit itself.
 */
export function toThousandths(quantity: number): number {
  return Math.round(quantity * 1000);
}

export function fromThousandths(thousandths: number): number {
  return thousandths / 1000;
}
