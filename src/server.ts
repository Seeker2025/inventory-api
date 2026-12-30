import { buildApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { migrateDatabase, openDatabase } from "./db/client.ts";

const config = loadConfig(process.env);
const db = openDatabase(config.databasePath);
migrateDatabase(db);

const app = buildApp(db, { logger: true, cookieSecure: config.cookieSecure });
await app.listen({ port: config.port, host: config.host });
