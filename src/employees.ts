import { eq } from "drizzle-orm";
import type { Database } from "./db/client.ts";
import { employees } from "./db/schema.ts";
import { hashPassword, unmatchablePasswordHash, verifyPassword } from "./passwords.ts";

export interface Employee {
  id: number;
  username: string;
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

/** Returns the Employee these credentials belong to, or `undefined` if they are wrong. */
export async function verifyCredentials(
  db: Database,
  username: string,
  password: string,
): Promise<Employee | undefined> {
  const employee = isValidUsername(username)
    ? db.select().from(employees).where(eq(employees.username, username.toLowerCase())).get()
    : undefined;
  // An unknown username takes as long as a wrong password, so timing doesn't reveal who exists.
  const passwordHash = employee?.passwordHash ?? unmatchablePasswordHash;
  const passwordMatches = await verifyPassword(password, passwordHash);
  if (!employee || !passwordMatches) return undefined;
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
