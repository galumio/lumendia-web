import datos from '../../public/tarot/data/cards.json' with { type: 'json' };
export const cartas = datos.cartas.slice(0, 3);
// Texto controlado de test, no es una muestra generada por Gemini.
export function textoValido(cs = cartas) {
  return `${cs[0].nombre} pone el foco en el lugar desde el que estás mirando tu situación. Hay algo que ya reconocés, aunque todavía te cueste darle espacio en tus decisiones. Podés empezar por distinguir lo que querés sostener de aquello que seguís haciendo por costumbre. No hace falta resolver todo junto: mirar con atención una conversación pendiente puede ayudarte a entender qué necesitás expresar y qué preferís escuchar antes de tomar una posición.

Con ${cs[1].en_frase}, ese movimiento encuentra una zona menos visible. Tal vez estés dedicando mucho esfuerzo a responder expectativas ajenas y te quede poco lugar para reconocer las propias. Las cartas se relacionan como dos maneras de acercarte al mismo asunto: una muestra el impulso y la otra invita a prestarle atención al modo en que lo llevás adelante. Revisá qué parte de tu malestar cambia cuando te permitís nombrar lo que necesitás sin tener que justificarlo enseguida.

${cs[2].nombre} agrega una posibilidad de elaboración. Su lugar en el desenlace invita a convertir lo que observaste en un gesto concreto y elegido por vos. Puede ser abrir un diálogo, ordenar una prioridad o reconocer un límite que venís dejando de lado. El valor de ese gesto está en que puedas sostenerlo desde tu experiencia, sin depender de respuestas que todavía no conocés. ¿Qué decisión pequeña te permitiría tratar con más cuidado eso que hoy querés construir?`;
}
export const respuesta = (text = textoValido()) => Response.json({ candidates: [{ finishReason: 'STOP', content: { parts: [{ text }] } }] });
