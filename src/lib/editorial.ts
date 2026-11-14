import {bookOffers} from './book-offers.mjs';
// Clasificación editorial separada de los manuscritos importados.
export type ReadingScope = 'complete' | 'additional-paid' | 'sample' | 'commercial';
export const featuredBookSlug = 'como-estudiar-para-un-final';
export function readingScope(book:{slug:string;sample?:boolean;completeReading?:boolean}):ReadingScope {
 if(bookOffers[book.slug]?.samplePages?.length) return 'sample';
 if(bookOffers[book.slug]) return 'commercial';
 if(book.sample) return 'sample';
 return book.slug==='ia-para-docentes'&&!book.completeReading ? 'additional-paid' : 'complete';
}
export const scopeLabels = {
 es:{commercial:'Guía completa en Payhip',complete:'Lectura completa gratuita','additional-paid':'Guía gratuita con contenido adicional de pago',sample:'Muestra del ebook comercial'},
 en:{commercial:'Full guide on Payhip',complete:'Complete free reading','additional-paid':'Free guide with additional paid content',sample:'Sample of the commercial ebook'}
};
export const scopeLabel=(book:{slug:string;sample?:boolean;completeReading?:boolean;language?:'es'|'en'},language=book.language??'es')=>scopeLabels[language][readingScope(book)];
