/// <reference types="node" />
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

import type { Database } from '@/data/database';

/** A real SQLite database in memory, behind the same functions as the one on the phone. */
export function testDatabase() {
  const sqlite = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
  const valuesOf = (params: unknown[]) => params.flat() as SQLInputValue[];
  const db = {
    execAsync: async (source: string) => sqlite.exec(source),
    runAsync: async (source: string, ...params: unknown[]) => {
      const { changes, lastInsertRowid } = sqlite.prepare(source).run(...valuesOf(params));
      return { changes: Number(changes), lastInsertRowId: Number(lastInsertRowid) };
    },
    getFirstAsync: async (source: string, ...params: unknown[]) =>
      sqlite.prepare(source).get(...valuesOf(params)) ?? null,
    getAllAsync: async (source: string, ...params: unknown[]) =>
      sqlite.prepare(source).all(...valuesOf(params)),
    withTransactionAsync: async (task: () => Promise<void>) => {
      sqlite.exec('BEGIN');
      try {
        await task();
        sqlite.exec('COMMIT');
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
  };
  return db as unknown as Database;
}
