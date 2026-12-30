import { deactivateEmployee } from "../employees.ts";
import { openMigratedDatabase, runCommand } from "./command.ts";

const usage = "Usage: npm run employee:deactivate <username>";

await runCommand(usage, async (username, databasePath) => {
  const employee = deactivateEmployee(openMigratedDatabase(databasePath), username);
  return `Employee "${employee.username}" deactivated`;
});
