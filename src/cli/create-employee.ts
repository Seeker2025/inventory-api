import { loadConfig } from "../config.ts";
import { migrateDatabase, openDatabase } from "../db/client.ts";
import { createEmployee } from "../employees.ts";
import { readNewPassword } from "./password-input.ts";

try {
  const [username, ...unexpected] = process.argv.slice(2);
  if (username === undefined || unexpected.length > 0) {
    throw new Error(
      "Usage: npm run employee:create <username>\nThe password is asked for, or read from stdin.",
    );
  }
  const config = loadConfig(process.env);
  const password = await readNewPassword(process.stdin, process.stderr);

  const db = openDatabase(config.databasePath);
  migrateDatabase(db);
  const employee = await createEmployee(db, username, password);
  console.log(`Employee "${employee.username}" created`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
