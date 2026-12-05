
import type Database from "better-sqlite3";

const CURRENT_SCHEMA_VERSION = 3;

type Migration = (database: Database.Database) => void;

const migrations: Record<number, Migration> = {
  1: (database) => {
    database.exec(`
      CREATE TABLE IF NOT EXISTS chat_messages (
        id TEXT PRIMARY KEY,
        session_id TEXT NOT NULL,
        role TEXT NOT NULL CHECK (role IN ('user', 'assistant')),
        content TEXT NOT NULL,
        created_at INTEGER NOT NULL,
        model TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_chat_messages_session
      ON chat_messages (session_id, created_at, id);
    `);
  },

  2: (database) => {
    database.exec(`
      ALTER TABLE chat_messages
      ADD COLUMN provider_id TEXT;
    `);
  },
    3: (database) => {
    database.exec(`
      ALTER TABLE chat_messages
      ADD COLUMN attachments TEXT;
    `);
  },
};

export function runMigrations(database: Database.Database): void {
  const currentVersion = database.pragma("user_version", {
    simple: true,
  }) as number;

  if (currentVersion > CURRENT_SCHEMA_VERSION) {
    throw new Error(
      `Database version ${currentVersion} is newer than supported version ${CURRENT_SCHEMA_VERSION}.`,
    );
  }

  for (
    let nextVersion = currentVersion + 1;
    nextVersion <= CURRENT_SCHEMA_VERSION;
    nextVersion++
  ) {
    const migration = migrations[nextVersion];

    if (!migration) {
      throw new Error(`Missing database migration for version ${nextVersion}.`);
    }

    const migrate = database.transaction(() => {
      migration(database);
      database.pragma(`user_version = ${nextVersion}`);
    });

    migrate();
  }
}
