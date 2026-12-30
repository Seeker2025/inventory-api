import { integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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

export const products = sqliteTable("products", {
  id: integer().primaryKey(),
  name: text().notNull(),
  /** Always in upper case. */
  sku: text().notNull().unique(),
  unit: text({ enum: UNITS }).notNull(),
});
