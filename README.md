# 📝 Notes App — TypeScript + SQLite (WASM) sin backend

App de notas **fullstack sin servidor**: la base de datos SQLite se ejecuta
_dentro del navegador_ compilada a WebAssembly y se guarda automáticamente en
IndexedDB. Se despliega en **GitHub Pages** y funciona **offline** como PWA
instalable.

> Demuestra que se puede correr **TypeScript + SQLite completo** desde un enlace
> estático de GitHub Pages, sin Node.js ni base de datos en producción.

**🔗 Demo:** https://robertochacon.github.io/notes-app/

---

## ✨ Funciones

- ➕ Crear, editar y eliminar notas
- 🔍 Búsqueda instantánea (título, contenido y etiquetas)
- ↕️ Ordenar por actualización, creación, título o favoritas
- 🏷️ Etiquetas
- ⭐ Favoritos
- 🌙 Tema oscuro / claro
- 💾 Persistencia automática en IndexedDB
- 📤 Exportar la base a un archivo `.sqlite3`
- 📥 Importar otra base `.sqlite3`
- 📱 PWA instalable en Android e iPhone
- ✈️ Funciona sin conexión
- ⌨️ Atajos: `Ctrl/⌘ + S` guardar · `Ctrl/⌘ + N` nueva nota

## 🧱 Tecnologías

| Capa            | Herramienta                                   |
| --------------- | --------------------------------------------- |
| Lenguaje        | TypeScript                                     |
| Bundler / dev   | Vite                                           |
| Base de datos   | SQLite WebAssembly (`@sqlite.org/sqlite-wasm`) |
| Persistencia    | IndexedDB (`idb`)                              |
| Offline / PWA   | `vite-plugin-pwa` (Workbox)                    |
| Hosting         | GitHub Pages (GitHub Actions)                  |

**No hay backend.** Todo ocurre en el cliente.

## 🗄️ Esquema

```sql
CREATE TABLE notes (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  title      TEXT NOT NULL,
  content    TEXT,
  tags       TEXT NOT NULL DEFAULT '',
  favorite   INTEGER NOT NULL DEFAULT 0,
  created_at TEXT,
  updated_at TEXT
);
```

## 🏗️ Cómo funciona la persistencia

1. Al arrancar, `initDb()` inicializa el módulo WASM de SQLite.
2. Si hay una base guardada en IndexedDB, se **deserializa** en memoria
   (`sqlite3_deserialize`); si no, se crea una nueva.
3. Tras cada cambio, la base se **serializa** a bytes
   (`sqlite3_js_db_export`) y se guarda en IndexedDB (con _debounce_).

Se usa una base en memoria + IndexedDB (en lugar de OPFS) a propósito: OPFS
requiere cabeceras `COOP`/`COEP` que GitHub Pages no permite establecer. Este
enfoque funciona en **cualquier** hosting estático.

## 🚀 Desarrollo

```bash
npm install
npm run icons   # genera los PNG del PWA desde public/favicon.svg (una vez)
npm run dev     # http://localhost:5173
```

## 📦 Build

```bash
npm run build     # genera /dist
npm run preview   # previsualiza el build
```

## 🌐 Despliegue

El push a `main` dispara el workflow de GitHub Actions
(`.github/workflows/deploy.yml`), que compila y publica `dist/` en GitHub Pages.

Requisito: en **Settings → Pages**, _Source_ debe estar en **GitHub Actions**.

## 📁 Estructura

```
notes-app/
├── index.html
├── vite.config.ts
├── src/
│   ├── main.ts      # bootstrap
│   ├── db.ts        # SQLite WASM + persistencia IndexedDB
│   ├── notes.ts     # CRUD / lógica de negocio
│   ├── ui.ts        # render e interacción
│   └── style.css
├── public/favicon.svg
├── scripts/gen-icons.mjs
└── .github/workflows/deploy.yml
```

## 📄 Licencia

MIT
