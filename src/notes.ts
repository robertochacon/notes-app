// notes.ts
// ---------------------------------------------------------------------------
// Lógica de negocio de las notas. Traduce acciones de la UI a SQL y dispara
// la persistencia tras cada mutación.
// ---------------------------------------------------------------------------

import { all, run, scalar, persist } from './db';

export interface Note {
  id: number;
  title: string;
  content: string;
  tags: string; // separadas por comas
  favorite: number; // 0 | 1
  created_at: string;
  updated_at: string;
}

export type SortKey = 'updated' | 'created' | 'title' | 'favorite';

const ORDER_BY: Record<SortKey, string> = {
  updated: 'updated_at DESC',
  created: 'created_at DESC',
  title: 'title COLLATE NOCASE ASC',
  favorite: 'favorite DESC, updated_at DESC',
};

export function listNotes(search = '', sort: SortKey = 'updated'): Note[] {
  const order = ORDER_BY[sort] ?? ORDER_BY.updated;
  const q = search.trim();
  if (q) {
    const like = `%${q}%`;
    return all<Note>(
      `SELECT * FROM notes
       WHERE title LIKE ? OR content LIKE ? OR tags LIKE ?
       ORDER BY ${order}`,
      [like, like, like],
    );
  }
  return all<Note>(`SELECT * FROM notes ORDER BY ${order}`);
}

export function getNote(id: number): Note | undefined {
  return all<Note>('SELECT * FROM notes WHERE id = ?', [id])[0];
}

export interface NoteInput {
  title: string;
  content: string;
  tags: string;
}

export function createNote(data: NoteInput): number {
  const now = new Date().toISOString();
  run(
    `INSERT INTO notes (title, content, tags, favorite, created_at, updated_at)
     VALUES (?, ?, ?, 0, ?, ?)`,
    [data.title, data.content, data.tags, now, now],
  );
  const id = scalar<number>('SELECT last_insert_rowid()');
  persist();
  return id;
}

export function updateNote(id: number, data: NoteInput): void {
  const now = new Date().toISOString();
  run(
    `UPDATE notes SET title = ?, content = ?, tags = ?, updated_at = ? WHERE id = ?`,
    [data.title, data.content, data.tags, now, id],
  );
  persist();
}

export function deleteNote(id: number): void {
  run('DELETE FROM notes WHERE id = ?', [id]);
  persist();
}

export function toggleFavorite(id: number): void {
  run(
    'UPDATE notes SET favorite = CASE favorite WHEN 1 THEN 0 ELSE 1 END WHERE id = ?',
    [id],
  );
  persist();
}

export function countNotes(): number {
  return scalar<number>('SELECT COUNT(*) FROM notes');
}

/** Devuelve la lista única de etiquetas usadas, ordenada alfabéticamente. */
export function allTags(): string[] {
  const rows = all<{ tags: string }>("SELECT tags FROM notes WHERE tags <> ''");
  const set = new Set<string>();
  for (const row of rows) {
    for (const tag of splitTags(row.tags)) set.add(tag);
  }
  return [...set].sort((a, b) => a.localeCompare(b, 'es'));
}

export function splitTags(tags: string): string[] {
  return tags
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);
}

/** Normaliza la cadena de etiquetas: sin duplicados ni espacios sobrantes. */
export function normalizeTags(tags: string): string {
  return [...new Set(splitTags(tags))].join(', ');
}
