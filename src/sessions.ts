import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull, lte } from "drizzle-orm";
import type { Database, Transaction } from "./db/client.ts";
import { employees, sessions } from "./db/schema.ts";
import type { Employee, VerifiedCredentials } from "./employees.ts";

export const SESSION_LIFETIME_SECONDS = 7 * 24 * 60 * 60;

/**
 * Starts a Session and returns its token, which can't be recovered from the database later.
 * Returns `undefined` and changes nothing if the Employee has been deactivated or their password has
 * been changed since the credentials were verified.
 * Ends the Session that `previousToken` belongs to, if any, whichever Employee it is for.
 * Also deletes all expired Sessions, so that they don't pile up.
 */
export function createSession(
  db: Database,
  { employee, passwordHash }: VerifiedCredentials,
  previousToken?: string,
): string | undefined {
  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const expiresAt = new Date(now.getTime() + SESSION_LIFETIME_SECONDS * 1000);
  return db.transaction(
    (tx) => {
      const stillValid = tx
        .select({ id: employees.id })
        .from(employees)
        .where(
          and(
            eq(employees.id, employee.id),
            eq(employees.passwordHash, passwordHash),
            isNull(employees.deactivatedAt),
          ),
        )
        .get();
      if (!stillValid) return undefined;
      if (previousToken) deleteSession(tx, previousToken);
      tx.delete(sessions).where(lte(sessions.expiresAt, now)).run();
      tx.insert(sessions)
        .values({ tokenHash: hashToken(token), employeeId: employee.id, expiresAt })
        .run();
      return token;
    },
    // Takes the write lock before the check, so that a command can't change the Employee after it.
    { behavior: "immediate" },
  );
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

/** Ends the Session this token belongs to, if there is one. */
export function deleteSession(db: Database | Transaction, token: string): void {
  db.delete(sessions)
    .where(eq(sessions.tokenHash, hashToken(token)))
    .run();
}

/** Ends all of the Employee's Sessions, on every device. */
export function deleteEmployeeSessions(tx: Transaction, employeeId: number): void {
  tx.delete(sessions).where(eq(sessions.employeeId, employeeId)).run();
}

function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
