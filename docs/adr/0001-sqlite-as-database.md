# SQLite as the database

The API serves one small shop from a single server process, so we store data in a SQLite file (through Drizzle and `better-sqlite3`) instead of running PostgreSQL. This leaves no database server to install, secure or back up separately, and lets each test use its own in-memory database.

The cost is that moving to PostgreSQL later means rewriting the Drizzle schema and the migrations, because both are dialect-specific. Revisit this decision if the API needs more than one server instance, heavy concurrent writes, or hosting without a persistent disk.
