import type { SQLiteDatabase } from 'expo-sqlite';

import {
  SCHEMA_V1_SQL,
  SCHEMA_V2_EXTRA_TABLES_SQL,
  SCHEMA_V2_PROFILE_COLUMNS,
} from '@/db/schema';

export const LATEST_SCHEMA_VERSION = 2;

export async function runMigrations(db: SQLiteDatabase): Promise<void> {
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const currentVersion = row?.user_version ?? 0;

  if (currentVersion >= LATEST_SCHEMA_VERSION) return;

  await db.withTransactionAsync(async () => {
    if (currentVersion < 1) {
      await db.execAsync(SCHEMA_V1_SQL);
    }

    // Ensure v2 tables and profile columns exist cleanly on both fresh and upgraded DBs
    if (currentVersion < 2) {
      await db.execAsync(SCHEMA_V2_EXTRA_TABLES_SQL);
      const existingCols = await db.getAllAsync<{ name: string }>('PRAGMA table_info(user_profile)');
      const colSet = new Set(existingCols.map((c) => c.name));
      for (const col of SCHEMA_V2_PROFILE_COLUMNS) {
        if (!colSet.has(col.name)) {
          await db.execAsync(col.ddl);
        }
      }
    }

    await db.execAsync(`PRAGMA user_version = ${LATEST_SCHEMA_VERSION}`);
  });
}
