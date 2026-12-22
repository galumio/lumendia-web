import { evaluarPregunta } from '../../public/tarot/js/filtro.js';

// Listas y límites editables.
const MIN_PALABRAS = 150, MAX_PALABRAS = 420;
const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
const DIAS = ['lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado', 'domingo'];
const NUMEROS = ['un', 'una', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce'];
const PROMESAS = ['te garantizo', 'seguro que va', 'sin duda va', 'definitivamente va', 'va a volver', 'vas a conocer', 'vas a ganar'];
const AUTORREFERENCIAS = ['como ia', 'inteligencia artificial', 'como modelo', 'soy un'];
const CATEGORIAS = ['salud', 'embarazo', 'inversiones'];
const MARKDOWN = /^\s*(?:[#*-]|\d+\.)|\*\*.+?\*\*/m;
const URLS = /(?:\b[a-z][a-z\d+.-]*:\/\/|www\.|\b[\p{L}\d-]+\.[\p{L}]{2,}\b)/iu;
const EMOJIS = /\p{Extended_Pictographic}|\p{Regional_Indicator}|[\uFE0F\u20E3]/u;
const normalizar = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const escapar = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const contiene = (s, lista) => new RegExp('\\b(?:' + lista.map(escapar).join('|') + ')\\b').test(s);

export function validarLectura(texto, cartas) {
  const no = motivo => ({ ok: false, motivo });
  if (typeof texto !== 'string') return no('longitud');
  const palabras = texto.trim().split(/\s+/).filter(Boolean).length;
  if (palabras < MIN_PALABRAS || palabras > MAX_PALABRAS) return no('longitud');
  if (MARKDOWN.test(texto)) return no('markdown');
  if (URLS.test(texto)) return no('url');
  if (EMOJIS.test(texto)) return no('emoji');
  const normal = normalizar(texto).replace(/\s+/g, ' ');
  const numero = '(?:\\d+|' + NUMEROS.join('|') + ')';
  if (contiene(normal, MESES) ||
      new RegExp('\\b(?:' + DIAS.join('|') + ')\\s+(?:el\\s+)?' + numero + '\\b').test(normal) ||
      new RegExp('\\b(?:en|dentro de)\\s+' + numero + '\\s+(?:dias?|semanas?|mes(?:es)?|anos?|horas?)\\b').test(normal)) return no('plazo');
  if (contiene(normal, PROMESAS)) return no('promesa');
  if (contiene(normal, AUTORREFERENCIAS)) return no('autorreferencia');
  if (!Array.isArray(cartas) || cartas.length !== 3 ||
      !cartas.every(c => c && contiene(normal, [c.nombre, c.en_frase].filter(Boolean).map(normalizar)))) return no('cartas');
  let sinCartas = normal;
  for (const c of cartas) {
    for (const nombre of [c.nombre, c.en_frase].filter(Boolean)) {
      sinCartas = sinCartas.replace(new RegExp('\\b' + escapar(normalizar(nombre)) + '\\b', 'g'), ' ');
    }
  }
  // Evaluar también por oración evita que una categoría legal/muerte anterior
  // oculte salud, embarazo o inversiones en otra oración.
  for (const fragmento of [sinCartas, ...sinCartas.split(/[.!?;\n]+/)]) {
    const filtro = evaluarPregunta(fragmento);
    if (filtro.resultado === 'crisis') return no('crisis');
    if (filtro.resultado === 'tema' && CATEGORIAS.includes(filtro.categoria) && !/\bprofesional\b/.test(normal)) return no('tema');
  }
  return { ok: true };
}
