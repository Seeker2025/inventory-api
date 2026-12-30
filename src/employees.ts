import { eq } from "drizzle-orm";
import type { Database, Transaction } from "./db/client.ts";
import { employees } from "./db/schema.ts";
import { hashPassword, unmatchablePasswordHash, verifyPassword } from "./passwords.ts";
import { deleteEmployeeSessions } from "./sessions.ts";

export interface Employee {
  id: number;
  username: string;
}

export interface VerifiedCredentials {
  employee: Employee;
  /** The hash that the password was verified against. */
  passwordHash: string;
}

/** Throws an error with a message for the Owner if the Employee can't be created. */
export async function createEmployee(
  db: Database,
  username: string,
  password: string,
): Promise<Employee> {
  requireValidUsername(username);
  requireValidPassword(password);
  const passwordHash = await hashPassword(password);
  const employee = db
    .insert(employees)
    .values({ username: username.toLowerCase(), passwordHash, createdAt: new Date() })
    .onConflictDoNothing({ target: employees.username })
    .returning({ id: employees.id, username: employees.username })
    .get();
  // Drizzle's types don't say so, but nothing is returned when the insert is skipped.
  if (!employee) throw new Error(`Username "${username.toLowerCase()}" is already taken`);
  return employee;
}

/**
 * Replaces the Employee's password and ends all of their Sessions.
 * Throws an error with a message for the Owner if that can't be done.
 */
export async function changePassword(
  db: Database,
  username: string,
  password: string,
): Promise<Employee> {
  requireValidPassword(password);
  const passwordHash = await hashPassword(password);
  return db.transaction(
    (tx) => {
      const employee = requireActiveEmployee(tx, username);
      tx.update(employees).set({ passwordHash }).where(eq(employees.id, employee.id)).run();
      deleteEmployeeSessions(tx, employee.id);
      return employee;
    },
    { behavior: "immediate" },
  );
}

/**
 * Stops the Employee from logging in and ends all of their Sessions. Their record is kept.
 * Throws an error with a message for the Owner if that can't be done.
 */
export function deactivateEmployee(db: Database, username: string): Employee {
  return db.transaction(
    (tx) => {
      const employee = requireActiveEmployee(tx, username);
      tx.update(employees)
        .set({ deactivatedAt: new Date() })
        .where(eq(employees.id, employee.id))
        .run();
      deleteEmployeeSessions(tx, employee.id);
      return employee;
    },
    { behavior: "immediate" },
  );
}

/** Returns `undefined` if the credentials are wrong or the Employee is deactivated. */
export async function verifyCredentials(
  db: Database,
  username: string,
  password: string,
): Promise<VerifiedCredentials | undefined> {
  const employee = findEmployee(db, username);
  // An unknown username takes as long as a wrong password, so timing doesn't reveal who exists.
  const passwordHash = employee?.passwordHash ?? unmatchablePasswordHash;
  const passwordMatches = await verifyPassword(password, passwordHash);
  if (!employee || employee.deactivatedAt || !passwordMatches) return undefined;
  return { employee: { id: employee.id, username: employee.username }, passwordHash };
}

function findEmployee(db: Database | Transaction, username: string) {
  if (!isValidUsername(username)) return undefined;
  return db.select().from(employees).where(eq(employees.username, username.toLowerCase())).get();
}

function requireActiveEmployee(tx: Transaction, username: string): Employee {
  const employee = findEmployee(tx, username);
  if (!employee) throw new Error(`There is no Employee with the username "${username}"`);
  if (employee.deactivatedAt) throw new Error(`Employee "${employee.username}" is deactivated`);
  return { id: employee.id, username: employee.username };
}

/** Checks the username as entered: lower case turns some other characters into Latin letters. */
function isValidUsername(username: string): boolean {
  return /^[A-Za-z0-9._-]{3,32}$/.test(username);
}

function requireValidUsername(username: string): void {
  if (!isValidUsername(username)) {
    throw new Error(
      'Username must be 3 to 32 characters: Latin letters, digits, ".", "_" and "-" only',
    );
  }
}

function requireValidPassword(password: string): void {
  // Counts characters outside the Basic Multilingual Plane, such as emoji, once and not twice.
  const length = [...password].length;
  if (length < 12 || length > 128) {
    throw new Error("Password must be 12 to 128 characters");
  }
}
