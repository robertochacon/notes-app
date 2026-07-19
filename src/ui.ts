// ui.ts
// ---------------------------------------------------------------------------
// Renderizado e interacción. DOM directo (sin framework), acorde a la
// plantilla vanilla-ts. Referencia los elementos definidos en index.html.
// ---------------------------------------------------------------------------

import {
  listNotes,
  getNote,
  createNote,
  updateNote,
  deleteNote,
  toggleFavorite,
  countNotes,
  splitTags,
  normalizeTags,
  type Note,
  type SortKey,
} from './notes';
import { exportBytes, importBytes, persistNow } from './db';

// -- Estado ------------------------------------------------------------------

let selectedId: number | null = null;
let search = '';
let sort: SortKey = 'updated';

// -- Utilidades DOM ----------------------------------------------------------

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} no encontrado`);
  return el as T;
}

// Referencias (se rellenan en mountUI)
let elList: HTMLUListElement;
let elCount: HTMLElement;
let elSearch: HTMLInputElement;
let elSort: HTMLSelectElement;
let elTitle: HTMLInputElement;
let elTags: HTMLInputElement;
let elContent: HTMLTextAreaElement;
let elMode: HTMLElement;
let elMeta: HTMLElement;
let elDelete: HTMLButtonElement;
let elFav: HTMLButtonElement;

// -- Formato de tiempo relativo (es) ----------------------------------------

const rtf = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });

function relativeTime(iso: string): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffSec = Math.round((then - Date.now()) / 1000);
  const abs = Math.abs(diffSec);
  if (abs < 60) return rtf.format(Math.round(diffSec), 'second');
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffHour = Math.round(diffMin / 60);
  if (Math.abs(diffHour) < 24) return rtf.format(diffHour, 'hour');
  const diffDay = Math.round(diffHour / 24);
  if (Math.abs(diffDay) < 30) return rtf.format(diffDay, 'day');
  const diffMonth = Math.round(diffDay / 30);
  if (Math.abs(diffMonth) < 12) return rtf.format(diffMonth, 'month');
  return rtf.format(Math.round(diffMonth / 12), 'year');
}

function firstLine(text: string): string {
  const line = (text || '').split('\n').find((l) => l.trim().length > 0) ?? '';
  return line.trim();
}

// -- Toast --------------------------------------------------------------------

let toastTimer: ReturnType<typeof setTimeout> | undefined;

function toast(message: string): void {
  const el = $('toast');
  el.textContent = message;
  el.hidden = false;
  el.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.classList.remove('show');
    toastTimer = setTimeout(() => (el.hidden = true), 200);
  }, 2200);
}

// -- Render de la lista -------------------------------------------------------

function renderList(): void {
  const notes = listNotes(search, sort);
  elCount.textContent = String(notes.length);
  elList.replaceChildren();

  if (notes.length === 0) {
    const li = document.createElement('li');
    li.className = 'note-empty';
    li.textContent = search
      ? 'Sin resultados para tu búsqueda.'
      : 'No hay notas todavía. Crea la primera con "+ Nueva".';
    elList.appendChild(li);
    return;
  }

  for (const note of notes) {
    elList.appendChild(renderListItem(note));
  }
}

function renderListItem(note: Note): HTMLLIElement {
  const li = document.createElement('li');
  li.className = 'note-item';
  if (note.id === selectedId) li.classList.add('active');
  li.tabIndex = 0;
  li.setAttribute('role', 'button');

  const head = document.createElement('div');
  head.className = 'note-item-head';

  const title = document.createElement('span');
  title.className = 'note-item-title';
  title.textContent = note.title || 'Sin título';
  head.appendChild(title);

  if (note.favorite) {
    const star = document.createElement('span');
    star.className = 'note-item-star';
    star.textContent = '★';
    star.title = 'Favorita';
    head.appendChild(star);
  }
  li.appendChild(head);

  const preview = firstLine(note.content);
  if (preview) {
    const p = document.createElement('p');
    p.className = 'note-item-preview';
    p.textContent = preview;
    li.appendChild(p);
  }

  const meta = document.createElement('div');
  meta.className = 'note-item-meta';
  const time = document.createElement('span');
  time.textContent = relativeTime(note.updated_at);
  meta.appendChild(time);

  const tags = splitTags(note.tags);
  if (tags.length) {
    const tagWrap = document.createElement('span');
    tagWrap.className = 'note-item-tags';
    for (const tag of tags.slice(0, 3)) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = tag;
      tagWrap.appendChild(chip);
    }
    meta.appendChild(tagWrap);
  }
  li.appendChild(meta);

  const open = () => selectNote(note.id);
  li.addEventListener('click', open);
  li.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      open();
    }
  });

  return li;
}

// -- Editor -------------------------------------------------------------------

function renderEditor(): void {
  const note = selectedId != null ? getNote(selectedId) : undefined;

  if (!note) {
    selectedId = null;
    elMode.textContent = 'Nueva nota';
    elTitle.value = '';
    elTags.value = '';
    elContent.value = '';
    elMeta.textContent = '';
    elDelete.disabled = true;
    setFavButton(false);
    return;
  }

  elMode.textContent = 'Editando';
  elTitle.value = note.title;
  elTags.value = note.tags;
  elContent.value = note.content ?? '';
  elMeta.textContent = `Creada ${relativeTime(note.created_at)} · Actualizada ${relativeTime(
    note.updated_at,
  )}`;
  elDelete.disabled = false;
  setFavButton(note.favorite === 1);
}

function setFavButton(active: boolean): void {
  const star = elFav.querySelector('.star');
  if (star) star.textContent = active ? '★' : '☆';
  elFav.classList.toggle('active', active);
  elFav.setAttribute('aria-pressed', String(active));
}

function selectNote(id: number): void {
  selectedId = id;
  renderEditor();
  renderList();
  elTitle.focus();
}

function newNote(): void {
  selectedId = null;
  renderEditor();
  renderList();
  elTitle.focus();
}

function readForm() {
  return {
    title: elTitle.value.trim(),
    content: elContent.value,
    tags: normalizeTags(elTags.value),
  };
}

function saveCurrent(): void {
  const data = readForm();
  if (!data.title && !data.content.trim()) {
    toast('Escribe un título o algo de contenido.');
    elTitle.focus();
    return;
  }
  if (!data.title) data.title = firstLine(data.content).slice(0, 80) || 'Sin título';

  if (selectedId == null) {
    selectedId = createNote(data);
    toast('Nota creada');
  } else {
    updateNote(selectedId, data);
    toast('Cambios guardados');
  }
  renderEditor();
  renderList();
}

function deleteCurrent(): void {
  if (selectedId == null) return;
  const note = getNote(selectedId);
  const name = note?.title || 'esta nota';
  if (!confirm(`¿Eliminar "${name}"? Esta acción no se puede deshacer.`)) return;
  deleteNote(selectedId);
  selectedId = null;
  renderEditor();
  renderList();
  toast('Nota eliminada');
}

function toggleFavCurrent(): void {
  if (selectedId == null) {
    toast('Guarda la nota antes de marcarla como favorita.');
    return;
  }
  toggleFavorite(selectedId);
  renderEditor();
  renderList();
}

// -- Exportar / Importar ------------------------------------------------------

function exportDatabase(): void {
  const bytes = exportBytes();
  const blob = new Blob([bytes.slice()], { type: 'application/x-sqlite3' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const stamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `notes-${stamp}.sqlite3`;
  a.click();
  URL.revokeObjectURL(url);
  toast('Base de datos exportada');
}

async function importDatabase(file: File): Promise<void> {
  if (!confirm('Importar reemplazará TODAS las notas actuales. ¿Continuar?')) return;
  try {
    const buffer = await file.arrayBuffer();
    await importBytes(new Uint8Array(buffer));
    selectedId = null;
    search = '';
    elSearch.value = '';
    renderEditor();
    renderList();
    toast(`Importadas ${countNotes()} notas`);
  } catch (err) {
    console.error(err);
    toast('No se pudo importar: archivo inválido.');
  }
}

// -- Tema ---------------------------------------------------------------------

const THEME_KEY = 'notes-app-theme';

function applyTheme(theme: 'dark' | 'light'): void {
  document.documentElement.setAttribute('data-theme', theme);
  const icon = document.querySelector('#btn-theme .theme-icon');
  if (icon) icon.textContent = theme === 'dark' ? '☀' : '☾';
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? '#0d0d12' : '#f6f6f7');
  localStorage.setItem(THEME_KEY, theme);
}

function initTheme(): void {
  const saved = localStorage.getItem(THEME_KEY) as 'dark' | 'light' | null;
  applyTheme(saved ?? 'dark');
}

// -- Montaje ------------------------------------------------------------------

export function mountUI(): void {
  elList = $('note-list');
  elCount = $('count');
  elSearch = $('search');
  elSort = $('sort');
  elTitle = $('note-title');
  elTags = $('note-tags');
  elContent = $('note-content');
  elMode = $('editor-mode');
  elMeta = $('note-meta');
  elDelete = $('btn-delete');
  elFav = $('btn-fav');

  initTheme();

  // Búsqueda (con debounce ligero)
  let searchTimer: ReturnType<typeof setTimeout> | undefined;
  elSearch.addEventListener('input', () => {
    if (searchTimer) clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      search = elSearch.value;
      renderList();
    }, 120);
  });

  elSort.addEventListener('change', () => {
    sort = elSort.value as SortKey;
    renderList();
  });

  $('note-form').addEventListener('submit', (e) => {
    e.preventDefault();
    saveCurrent();
  });

  $('btn-new').addEventListener('click', newNote);
  elDelete.addEventListener('click', deleteCurrent);
  elFav.addEventListener('click', toggleFavCurrent);
  $('btn-export').addEventListener('click', exportDatabase);
  $('btn-theme').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  const importInput = $('input-import') as HTMLInputElement;
  importInput.addEventListener('change', () => {
    const file = importInput.files?.[0];
    if (file) void importDatabase(file);
    importInput.value = '';
  });

  // Atajos de teclado
  document.addEventListener('keydown', (e) => {
    const meta = e.ctrlKey || e.metaKey;
    if (meta && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrent();
    } else if (meta && e.key.toLowerCase() === 'n') {
      e.preventDefault();
      newNote();
    }
  });

  // Persistir antes de cerrar/ocultar la pestaña.
  window.addEventListener('beforeunload', () => void persistNow());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void persistNow();
  });

  // Primer render.
  renderEditor();
  renderList();

  // Mostrar la app, ocultar el arranque.
  const boot = document.getElementById('boot');
  if (boot) boot.hidden = true;
  const app = document.getElementById('app');
  if (app) app.hidden = false;
}
