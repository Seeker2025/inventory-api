import { createEmployee } from "../employees.ts";
import { openMigratedDatabase, runCommand } from "./command.ts";
import { readNewPassword } from "./password-input.ts";

const usage =
  "Usage: npm run employee:create <username>\nThe password is asked for, or read from stdin.";

await runCommand(usage, async (username, databasePath) => {
  const password = await readNewPassword(process.stdin, process.stderr);
  const employee = await createEmployee(openMigratedDatabase(databasePath), username, password);
  return `Employee "${employee.username}" created`;
});
