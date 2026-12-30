import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const employees = sqliteTable("employees", {
  id: integer().primaryKey(),
  /** Always in lower case. */
  username: text().notNull().unique(),
  /** Includes the salt and the hashing parameters. */
  passwordHash: text("password_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
  /** Empty while the Employee is active. */
  deactivatedAt: integer("deactivated_at", { mode: "timestamp_ms" }),
});

export const sessions = sqliteTable("sessions", {
  /** SHA-256 of the token. The token itself is only in the Employee's cookie. */
  tokenHash: text("token_hash").primaryKey(),
  employeeId: integer("employee_id")
    .notNull()
    .references(() => employees.id),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
});

export const UNITS = ["pcs", "kg", "l", "m"] as const;

export const MOVEMENT_TYPES = ["receipt", "write-off"] as const;

export const products = sqliteTable("products", {
  id: integer().primaryKey(),
  name: text().notNull(),
  /** Always in upper case. */
  sku: text().notNull().unique(),
  unit: text({ enum: UNITS }).notNull(),
  /** In whole thousandths of the unit. Empty if the Product has no Minimum Stock. */
  minimumStockThousandths: integer("minimum_stock_thousandths"),
});

/** Rows are only ever added: a Movement is never changed or deleted. */
export const movements = sqliteTable(
  "movements",
  {
    id: integer().primaryKey(),
    productId: integer("product_id")
      .notNull()
      .references(() => products.id),
    type: text({ enum: MOVEMENT_TYPES }).notNull(),
    /** In whole thousandths of the Product's unit, so that sums are exact. */
    quantityThousandths: integer("quantity_thousandths").notNull(),
    note: text(),
    recordedAt: integer("recorded_at", { mode: "timestamp_ms" }).notNull(),
    /** The Employee who recorded the Movement. */
    employeeId: integer("employee_id")
      .notNull()
      .references(() => employees.id),
  },
  (table) => [index("movements_product_id_index").on(table.productId)],
);
