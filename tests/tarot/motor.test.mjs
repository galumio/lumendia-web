import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { armarTextoGratis } from '../../public/tarot/js/motor.js';
const datos = JSON.parse(await readFile(new URL('../../public/tarot/data/cards.json', import.meta.url), 'utf8'));
assert.equal(datos.cartas.length, 22);
assert.equal(new Set(datos.cartas.map(c => c.id)).size, 22);
for (const c of datos.cartas) for (const pos of ['pos1', 'pos2']) for (const i of datos.intenciones) assert.ok(c[pos][i]?.trim());
console.log('OK 22 cartas, IDs únicos y 8 textos por carta');
for (const t1 of ['luminosa', 'abierta', 'aspera']) for (const t2 of ['luminosa', 'abierta', 'aspera']) {
  assert.equal(datos.conectores[t1][t2].length, 3);
  for (const c of datos.conectores[t1][t2]) assert.ok(c.includes('{carta2_frase}'));
}
console.log('OK 9 combinaciones de tonos, 3 conectores y marcador');
for (let n = 0; n < 1000; n++) {
  const a = n % 22, b = (a + 1 + Math.floor(n / 22) % 21) % 22;
  const t = { cartas: [datos.cartas[a].id, datos.cartas[b].id], intencion: datos.intenciones[n % 4], conector_idx: n % 3 };
  const texto = armarTextoGratis(t, datos);
  assert.equal(texto.carta1, datos.cartas[a].pos1[t.intencion]);
  assert.equal(texto.carta2, datos.cartas[b].pos2[t.intencion]);
  assert.deepEqual(texto, armarTextoGratis(t, datos));
  for (const valor of Object.values(texto)) { assert.ok(valor?.trim()); assert.doesNotMatch(valor, /\b(?:de el|a el)\b|\{carta2_frase\}/); }
}
console.log('OK 1000 tiradas estables, sin marcadores ni «de el»/«a el»');

