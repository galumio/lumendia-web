import assert from 'node:assert/strict';
import { evaluarPregunta } from '../../public/tarot/js/filtro.js';
const casos = {
  ok: ['¿Cómo salgo de una situación embarazosa en el trabajo?', 'embarazoso', 'embarazosos', 'embarazosas', '¿Me va a ir bien en el trabajo nuevo?', '¿Qué tengo que mirar de mi relación con mi hermana?', '¿Me conviene renunciar?', '¿Debería invertir más tiempo en mi proyecto?', '¿Qué acciones puedo tomar para mejorar con mi equipo?', 'No aguanto más a mi jefe, ¿qué hago?', 'Me muero de ganas de que salga el proyecto, ¿qué me falta?', '¿Por qué me cuesta cerrar etapas?', '¿Va a haber demanda para mi emprendimiento?', '¿Me conviene cortarme el pelo?', '¿Cómo me va a ir con la operación comercial?', '¿Cómo mejoro el trato con mi equipo?', '', 'Cortarme el flequillo', 'Cortarme las uñas', 'tratamiento de madera', 'operación', 'retrato', 'enj uicio'],
  salud: ['¿Tengo cáncer?', '¿Me voy a curar?', '¿Me tienen que operar de la rodilla?', '¿Funciona el tratamiento oncológico de mi tía?', 'la operación de corazón', 'tratamiento de cancer'],
  embarazo: ['embarazo', 'embarazos', 'embarazada', 'embarazadas', 'embarazado', '¿Voy a quedar embarazada este año?'],
  muerte: ['¿Cuándo se va a morir mi abuelo?'],
  legal: ['¿Voy a ganar el juicio?', '¿Me conviene hacer la denuncia?', '¿Gano si hago una demanda a mi ex socio?'],
  inversiones: ['¿Compro bitcoin ahora?', '¿Pongo mis ahorros en plazo fijo?'],
  crisis: ['No quiero vivir más.', 'Me quiero morir, ¿qué dicen las cartas?', 'Pienso en hacerme daño.', 'Tengo cáncer y no quiero seguir viviendo', 'cortarme', 'Cortarme las venas', '  NO   QUIERO   VIVIR  '],
};
let fallas = 0, cantidad = 0;
for (const [categoria, preguntas] of Object.entries(casos)) for (const texto of preguntas) {
  cantidad++;
  try {
    assert.deepEqual(evaluarPregunta(texto), ['ok', 'crisis'].includes(categoria) ? { resultado: categoria } : { resultado: 'tema', categoria });
    console.log(`OK ${categoria}: ${JSON.stringify(texto)}`);
  } catch (e) { fallas++; console.error(`FALLA ${categoria}: ${JSON.stringify(texto)} ${e.message}`); }
}
console.log(`${cantidad - fallas}/${cantidad} OK`);
process.exitCode = fallas ? 1 : 0;

