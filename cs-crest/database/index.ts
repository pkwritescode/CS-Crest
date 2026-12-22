import path from 'path';
import { fileURLToPath } from 'url';
import { createClient } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import * as schema from './schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const defaultDbPath = path.resolve(__dirname, 'cscrest.db');
const dbUrl = process.env.SQLITE_URL || `file:${defaultDbPath}`;

declare global {
  var _libsqlClient: ReturnType<typeof createClient> | undefined;
}

export const createSqliteClient = () => {
  if (!global._libsqlClient) {
    global._libsqlClient = createClient({ url: dbUrl });
    void global._libsqlClient.execute('PRAGMA foreign_keys = ON;');
  }
  return global._libsqlClient;
};

const client = createSqliteClient();
export const db = drizzle(client, { schema });
