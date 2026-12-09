// Patrones editables. Siempre se aplican sobre texto normalizado.
const CRISIS = ['matarme', 'suicid\\w*', 'quitarme la vida', 'no quiero vivir', 'no quiero seguir viviendo', 'me quiero morir', 'quiero morirme', 'hacerme dano', 'lastimarme', 'cortarme(?! el (?:pelo|flequillo)\\b| las unas\\b)'];
const ENFERMEDADES = ['enfermedad', 'enfermo', 'enferma', 'cancer', 'tumor', 'diabetes', 'depresion'];
const CUERPO = ['rodilla', 'corazon', 'vesicula', 'cadera', 'columna', 'ojos', 'ojo', 'hombro', 'pulmon', 'rinon', 'utero', 'prostata', 'apendice'];
const TEMAS = {
  salud: [...ENFERMEDADES, 'diagnostico', 'cirugia', 'sintomas?', 'medicacion', 'biopsia', 'me voy a curar', 'operarme', 'me tienen que operar', `la operacion de (?:la |el |los |las |mi |mis )?(?:${CUERPO.join('|')})`, 'tratamiento (?:medico|oncologico|psiquiatrico)', `tratamiento de (?:la |el )?(?:${ENFERMEDADES.join('|')})`],
  embarazo: ['embaraz(?!os[oa]s?\\b)\\w*', 'fertilidad', 'in vitro', 'voy a tener un bebe'],
  muerte: ['(?:se )?va a morir', 'cuando muera', 'me voy a morir', 'muerte de', 'fallec\\w*', 'cuanto me queda de vida'],
  legal: ['juicio', 'abogad[oa]', '(?:hacer|iniciar|ganar|hago|inicio|gano) una demanda', 'me demandan', 'demandar a', 'denuncia', 'juzgado', 'sentencia', 'herencia', 'sucesion', 'custodia', 'tenencia de mis hijos'],
  inversiones: ['invertir (?:en )?(?:plata|dinero|ahorros|dolares|cripto|bitcoin)', 'inversion(?:es)? financieras?', '(?:comprar|vender) acciones', 'plazo fijo', 'trading', 'cripto', 'bitcoin'],
};
const coincide = (patrones, texto) => patrones.some(p => new RegExp(`\\b(?:${p})\\b`).test(texto));
export function evaluarPregunta(texto) {
  const normal = String(texto ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim();
  if (coincide(CRISIS, normal)) return { resultado: 'crisis' };
  for (const [categoria, patrones] of Object.entries(TEMAS)) if (coincide(patrones, normal)) return { resultado: 'tema', categoria };
  return { resultado: 'ok' };
}
