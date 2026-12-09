export function armarTextoGratis(tirada, datos) {
  const [c1, c2] = tirada.cartas.map(id => datos.cartas.find(c => c.id === id));
  if (!c1 || !c2 || !datos.intenciones.includes(tirada.intencion)) throw new Error('Tirada inválida');
  return {
    carta1: c1.pos1[tirada.intencion],
    conector: datos.conectores[c1.tono][c2.tono][tirada.conector_idx].replaceAll('{carta2_frase}', c2.en_frase).replace(/\bde el\b/g, 'del').replace(/\ba el\b/g, 'al'),
    carta2: c2.pos2[tirada.intencion],
  };
}
