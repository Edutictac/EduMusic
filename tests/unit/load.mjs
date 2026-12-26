// Carga scripts clásicos (sin módulos) del repositorio en un contexto aislado.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const read = (file) => readFileSync(path.join(ROOT, file), 'utf8');

export function createStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => { data.set(key, String(value)); },
    removeItem: (key) => { data.delete(key); },
  };
}

export function runScript(file, globals = {}, epilogue = '') {
  const window = {
    console: { log() {}, warn() {}, error() {} },
    localStorage: createStorage(),
    document: { readyState: 'complete', querySelectorAll: () => [], getElementById: () => null },
    addEventListener() {},
    dispatchEvent() {},
    setTimeout,
    clearTimeout,
    URL,
    URLSearchParams,
    ...globals,
  };
  window.window = window;
  vm.runInContext(`${read(file)}\n${epilogue}`, vm.createContext(window), { filename: file });
  return window;
}
