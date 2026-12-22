import { readFileSync } from 'node:fs';
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13) || (major === 23 && minor < 4)) {
  throw new Error('Se necesita Node >=22.13.0 (23 >=23.4.0); recomendado Node 24. Revisá node -v.');
}
const { DatabaseSync } = await import('node:sqlite');
export function baseMemoria() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys = ON');
  sqlite.exec(readFileSync(new URL('../migrations/0001_inicial.sql', import.meta.url), 'utf8'));
  sqlite.exec(readFileSync(new URL('../migrations/0002_motivo.sql', import.meta.url), 'utf8'));
  function prepare(sql) {
    let valores = [];
    return {
      bind(...args) { valores = args; return this; },
      run() { const r = sqlite.prepare(sql).run(...valores); return Promise.resolve({ success: true, meta: { changes: Number(r.changes) } }); },
      first() { return Promise.resolve(sqlite.prepare(sql).get(...valores) ?? null); },
      all() { return Promise.resolve({ results: sqlite.prepare(sql).all(...valores) }); },
      execute() { const r = sqlite.prepare(sql).run(...valores); return { success: true, meta: { changes: Number(r.changes) } }; }
    };
  }
  return {
    prepare, sqlite,
    async batch(statements) {
      sqlite.exec('BEGIN');
      try { const r = statements.map(s => s.execute()); sqlite.exec('COMMIT'); return r; }
      catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    }
  };
}
