import type { SQLiteDatabase } from 'expo-sqlite';

export async function getDatabase(): Promise<SQLiteDatabase> {
  throw new Error('SQLite is disabled on web; AsyncStorage repository is used.');
}
