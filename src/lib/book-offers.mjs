// Fichas comerciales: los originales permanecen privados y no generan lectores.
/** @type {Record<string, {description:string, url:string|null, freeUrl?:string|null, cta?:string, amazonUrl?:string, samplePages?:string[], sampleHashes?:Record<string,string>}>} */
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
  'cuidar-a-mama-o-papa': {
    description: 'Una guía para acompañar el cuidado cotidiano de mamá o papá con Alzheimer o demencia. Leé los dos primeros capítulos como muestra y conocé la guía completa.',
    url: 'https://payhip.com/b/O8QHv',
    cta: 'Comprar la guía completa',
    amazonUrl: 'https://www.amazon.com/dp/B0HNGSM89H',
    samplePages: ['que-es-la-demencia-y-que-esta-pasando', 'tipos-de-demencia'],
    sampleHashes: {"que-es-la-demencia-y-que-esta-pasando":"f3386c5af8a5c6f7769e4a804099ef3081d50e4e2671d6f6ee6077ff99a224ad","tipos-de-demencia":"5b8cd1757fccd3f7a0f34e9f5d6434d7bf0d0ed51535f31260f54301b9803bd9"},
  },
  'ia-para-el-dia-a-dia': {
    description: 'Una guía práctica para explorar la inteligencia artificial en las tareas de todos los días. Ideas y ejemplos para empezar a usarla con criterio.',
    url: 'https://payhip.com/b/FmX4P',
  },
};
/** @param {string} bookSlug @param {string} pageSlug */
export const publicPageAllowed = (bookSlug, pageSlug) => !bookOffers[bookSlug] || (bookOffers[bookSlug].samplePages??[]).includes(pageSlug);
/** @param {string} bookSlug */
export const offerRoutes = bookSlug => [`/libros/${bookSlug}/`, ...(bookOffers[bookSlug]?.samplePages??[]).map(slug=>`/libros/${bookSlug}/${slug}/`)];
/** Only links to withdrawn book sections change; all narrative text stays intact.
 * @param {string} html @param {string} slug
 */
export function sampleHtml(html, slug) {
  return html.replace(/href="(\/libros\/[^"#]+\/)(?:#[^"]*)?"/g, (original, route) =>
    route.startsWith(`/libros/${slug}/`) && !offerRoutes(slug).includes(route) ? `href="/libros/${slug}/#guia-completa"` : original);
}
/** @template {{slug:string, pages:any[], toc:any[]}} T @param {T} book @returns {T} */
export function publicBook(book) {
  const offer = bookOffers[book.slug];
  if (!offer) return book;
  const order=offer.samplePages??[];
  return {...book, description:offer.description,
    pages:book.pages.filter(p=>order.includes(p.slug)).map(p=>({...p,html:sampleHtml(p.html,book.slug)})),
    toc:book.toc.filter(p=>order.includes(p.slug)), topics:[], situations:[], readingOrder:order};
}
