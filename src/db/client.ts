import * as SQLite from 'expo-sqlite';

import { runMigrations } from '@/db/migrations';
import { seedCatalogIfNeeded } from '@/db/seeder';

const DB_NAME = 'sinew_v3.db';

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;

/**
 * Returns the initialized singleton SQLite database with WAL mode, foreign keys enforced,
 * migrations executed, and versioned system catalog seeded.
 */
export function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync(DB_NAME);
      await db.execAsync(`
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        PRAGMA synchronous = NORMAL;
      `);
      await runMigrations(db);
      await seedCatalogIfNeeded(db);
      return db;
    })();
  }
  return dbPromise;
}
