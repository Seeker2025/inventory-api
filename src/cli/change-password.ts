import { changePassword } from "../employees.ts";
import { openMigratedDatabase, runCommand } from "./command.ts";
import { readNewPassword } from "./password-input.ts";

const usage =
  "Usage: npm run employee:change-password <username>\nThe password is asked for, or read from stdin.";

await runCommand(usage, async (username, databasePath) => {
  const password = await readNewPassword(process.stdin, process.stderr);
  const employee = await changePassword(openMigratedDatabase(databasePath), username, password);
  return `Password of Employee "${employee.username}" changed`;
});
