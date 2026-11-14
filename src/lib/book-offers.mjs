// Fichas comerciales: los originales permanecen privados y no generan lectores.
/** @type {Record<string, {description:string, url:string, freeUrl?:string|null}>} */
export const bookOffers = {
  'ia-para-docentes': {
    description: 'Una guía práctica para incorporar la inteligencia artificial a tu trabajo docente. Ideas para preparar clases, crear actividades y revisar las respuestas con criterio.',
    url: 'https://payhip.com/b/hPo6v',
    freeUrl: 'https://payhip.com/b/pc2yb',
  },
  'ia-cotidiana-para-adultos-mayores': {
    description: 'Una introducción sencilla a la inteligencia artificial para la vida cotidiana. Aprendé paso a paso, con ejemplos claros y a tu ritmo.',
    url: 'https://payhip.com/b/CHPS9',
  },
};
/** @template {{slug:string}} T @param {T} book @returns {T} */
export function publicBook(book) {
  const offer = bookOffers[book.slug];
  return offer ? {...book, description: offer.description, pages: [], toc: [], topics: [], situations: [], readingOrder: []} : book;
}
