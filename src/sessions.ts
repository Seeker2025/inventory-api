import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt } from "drizzle-orm";
import type { Database } from "./db/client.ts";
import { employees, sessions } from "./db/schema.ts";
import type { Employee } from "./employees.ts";

export const SESSION_LIFETIME_SECONDS = 7 * 24 * 60 * 60;

/** Starts a Session and returns its token, which can't be recovered from the database later. */
export function createSession(db: Database, employeeId: number): string {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_SECONDS * 1000);
  db.insert(sessions)
    .values({ tokenHash: hashToken(token), employeeId, expiresAt })
    .run();
  return token;
}

/** Returns the Employee whose Session this token belongs to, unless the Session has expired. */
export function findSessionEmployee(db: Database, token: string): Employee | undefined {
  return db
    .select({ id: employees.id, username: employees.username })
    .from(sessions)
    .innerJoin(employees, eq(sessions.employeeId, employees.id))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, new Date())))
    .get();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
