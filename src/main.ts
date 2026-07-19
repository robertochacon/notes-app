// main.ts — punto de entrada.
import './style.css';
import { initDb } from './db';
import { mountUI } from './ui';

async function main(): Promise<void> {
  const status = document.getElementById('boot-status');
  try {
    await initDb();
    mountUI();
  } catch (err) {
    console.error('Fallo al iniciar la aplicación:', err);
    if (status) {
      status.textContent =
        'Error al iniciar SQLite. Revisa la consola del navegador.';
    }
  }
}

void main();
