// db.ts
// ---------------------------------------------------------------------------
// Capa de base de datos.
//
// Ejecuta SQLite compilado a WebAssembly (@sqlite.org/sqlite-wasm) en el hilo
// principal, con una base de datos en memoria. Tras cada cambio la base se
// serializa a bytes y se guarda en IndexedDB (vía `idb`), de forma que los
// datos persisten entre recargas y funcionan completamente offline.
//
// No se usa OPFS a propósito: OPFS exige cabeceras COOP/COEP (cross-origin
// isolation) que GitHub Pages no permite configurar. El enfoque
// export/deserialize funciona en cualquier hosting estático.
// ---------------------------------------------------------------------------

import sqlite3InitModule from '@sqlite.org/sqlite-wasm';
import { openDB, type IDBPDatabase } from 'idb';

const IDB_NAME = 'notes-app-storage';
const IDB_STORE = 'sqlite';
const IDB_KEY = 'database';

const SCHEMA = `
CREATE TABLE IF NOT EXISTS notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  content    TEXT,
  tags       TEXT NOT NULL DEFAULT '',
  favorite   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT,
  updated_at TEXT
);
`;

// El tipado de sqlite-wasm es parcial; usamos `any` para el runtime del módulo.
type Sqlite3 = any;
type DB = any;

let sqlite3: Sqlite3;
let db: DB;
let idb: IDBPDatabase | null = null;

// -- IndexedDB ---------------------------------------------------------------

async function getIdb(): Promise<IDBPDatabase> {
  if (idb) return idb;
  idb = await openDB(IDB_NAME, 1, {
    upgrade(database) {
      if (!database.objectStoreNames.contains(IDB_STORE)) {
        database.createObjectStore(IDB_STORE);
      }
    },
  });
  return idb;
}

async function loadBytes(): Promise<Uint8Array | undefined> {
  const store = await getIdb();
  return (await store.get(IDB_STORE, IDB_KEY)) as Uint8Array | undefined;
}

async function saveBytes(bytes: Uint8Array): Promise<void> {
  const store = await getIdb();
  await store.put(IDB_STORE, bytes, IDB_KEY);
}

// -- SQLite (de)serialización ------------------------------------------------

function openFromBytes(bytes: Uint8Array): DB {
  const p = sqlite3.wasm.allocFromTypedArray(bytes);
  const handle = new sqlite3.oo1.DB();
  const rc = sqlite3.capi.sqlite3_deserialize(
    handle.pointer,
    'main',
    p,
    bytes.byteLength,
    bytes.byteLength,
    sqlite3.capi.SQLITE_DESERIALIZE_FREEONCLOSE |
      sqlite3.capi.SQLITE_DESERIALIZE_RESIZEABLE,
  );
  handle.checkRc(rc);
  return handle;
}

/** Inicializa el módulo WASM y abre (o crea) la base de datos. */
export async function initDb(): Promise<void> {
  sqlite3 = await sqlite3InitModule({
    print: console.log,
    printErr: console.error,
  });

  const existing = await loadBytes();
  db = existing && existing.byteLength > 0 ? openFromBytes(existing) : new sqlite3.oo1.DB();

  // Idempotente: crea la tabla si es una base nueva.
  db.exec(SCHEMA);
}

// -- Persistencia ------------------------------------------------------------

/** Serializa la base actual a un `Uint8Array` (formato de archivo SQLite). */
export function exportBytes(): Uint8Array {
  return sqlite3.capi.sqlite3_js_db_export(db);
}

let persistTimer: ReturnType<typeof setTimeout> | undefined;

/** Guarda en IndexedDB con un pequeño debounce para agrupar cambios. */
export function persist(): void {
  if (persistTimer) clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    void persistNow();
  }, 250);
}

/** Guarda de inmediato (útil antes de cerrar la pestaña o al importar). */
export async function persistNow(): Promise<void> {
  if (persistTimer) {
    clearTimeout(persistTimer);
    persistTimer = undefined;
  }
  try {
    await saveBytes(exportBytes());
  } catch (err) {
    console.error('No se pudo persistir la base de datos:', err);
  }
}

/** Reemplaza la base actual por otra importada desde un archivo .sqlite3. */
export async function importBytes(bytes: Uint8Array): Promise<void> {
  const next = openFromBytes(bytes);
  next.exec(SCHEMA); // asegura el esquema por si viene de una versión previa
  try {
    db.close();
  } catch {
    /* ignore */
  }
  db = next;
  await persistNow();
}

// -- Helpers de consulta -----------------------------------------------------

// Nota: sqlite-wasm lanza "This statement has no bindable parameters" si se
// pasa un array de bind (aunque esté vacío) a una sentencia sin `?`. Por eso
// solo pasamos `bind` cuando realmente hay parámetros.

export function all<T = Record<string, unknown>>(sql: string, bind: unknown[] = []): T[] {
  return (bind.length ? db.selectObjects(sql, bind) : db.selectObjects(sql)) as T[];
}

export function run(sql: string, bind: unknown[] = []): void {
  if (bind.length) db.exec({ sql, bind });
  else db.exec(sql);
}

export function scalar<T = unknown>(sql: string, bind: unknown[] = []): T {
  return (bind.length ? db.selectValue(sql, bind) : db.selectValue(sql)) as T;
}
