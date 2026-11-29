
import Database from "better-sqlite3";
import { app } from "electron";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { runMigrations } from "./migrations";

let database: Database.Database | null = null;

export function initializeDatabase(): Database.Database {
  if (database) {
    return database;
  }

  const databasePath = join(app.getPath("userData"), "nexus.db");

  mkdirSync(dirname(databasePath), { recursive: true });

  const connection = new Database(databasePath);

  try {
    connection.pragma("journal_mode = WAL");
    connection.pragma("foreign_keys = ON");
    connection.pragma("busy_timeout = 5000");

    runMigrations(connection);

    database = connection;
    return connection;
  } catch (error) {
    connection.close();
    throw error;
  }
}

export function getDatabase(): Database.Database {
  if (!database) {
    throw new Error(
      "Database has not been initialized. Call initializeDatabase() first.",
    );
  }

  return database;
}

export function closeDatabase(): void {
  if (database) {
    database.close();
    database = null;
  }
}
