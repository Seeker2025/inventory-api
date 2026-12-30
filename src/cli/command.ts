import { loadConfig } from "../config.ts";
import { type Database, migrateDatabase, openDatabase } from "../db/client.ts";

/**
 * Runs a command whose only argument is a username, and prints the message it returns.
 * If it fails, prints the error's message and makes the process exit with a non-zero code.
 */
export async function runCommand(
  usage: string,
  command: (username: string, databasePath: string) => Promise<string>,
): Promise<void> {
  try {
    const [username, ...unexpected] = process.argv.slice(2);
    if (username === undefined || unexpected.length > 0) throw new Error(usage);
    console.log(await command(username, loadConfig(process.env).databasePath));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}

export function openMigratedDatabase(path: string): Database {
  const db = openDatabase(path);
  migrateDatabase(db);
  return db;
}
