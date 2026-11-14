import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,cpSync,mkdirSync,writeFileSync,unlinkSync} from 'node:fs';
import {join} from 'node:path';
import {bookOffers,publicBook,publicPageAllowed} from '../src/lib/book-offers.mjs';
import {verifyArtifact} from '../scripts/verify-public-artifact.mjs';
const load=slug=>JSON.parse(readFileSync(`src/content/books/${slug}.json`,'utf8').replace(/^\uFEFF/,''));
test('Solo los capítulos 1 y 2 del cuidador permanecen públicos; las otras guías no generan lectores',()=>{
 const original=load('cuidar-a-mama-o-papa'), projected=publicBook(original);
 assert.deepEqual(projected.readingOrder,original.toc.filter(c=>[1,2].includes(Number(c.number))).map(c=>c.slug));
 assert.equal(projected.pages.length,2);
 for(const p of projected.pages){
  const source=original.pages.find(x=>x.slug===p.slug);
  assert.equal(p.html.replace(/href="[^"]*"/g,''),source.html.replace(/href="[^"]*"/g,''));
  assert(p.html.includes('aviso-salud'));
 }
 for(const slug of ['ia-para-docentes','ia-cotidiana-para-adultos-mayores','ia-para-el-dia-a-dia'])assert.equal(publicBook(load(slug)).pages.length,0);
 assert(!publicPageAllowed(original.slug,'primeros-meses-despues-del-diagnostico'));
});
test('El verificador rechaza capítulos retirados, muestras ausentes y muestras alteradas',()=>{
 const root=mkdtempSync('.local/commercial-policy-');cpSync('dist-library',root,{recursive:true});
 assert.deepEqual(verifyArtifact(root),[]);
 for(const slug of Object.keys(bookOffers)){
  const source=load(slug).pages.find(p=>!publicPageAllowed(slug,p.slug));
  const dir=join(root,'libros',slug,source.slug);mkdirSync(dir,{recursive:true});
  const path=join(dir,'index.html');writeFileSync(path,`<article class="reader-content">${source.html}</article>`);
  assert(verifyArtifact(root).some(e=>e.includes('Lectura retirada:')));unlinkSync(path);
 }
 const sample=join(root,'libros/cuidar-a-mama-o-papa/tipos-de-demencia/index.html');const html=readFileSync(sample,'utf8');
 unlinkSync(sample);assert(verifyArtifact(root).some(e=>e.includes('Falta página autorizada:')));
 writeFileSync(sample,html.replace('<article class="reader-content"','<article class="reader-content" data-test="changed"').replace('</article>','Texto alterado</article>'));
 assert(verifyArtifact(root).some(e=>e.includes('Texto web alterado:')));
 writeFileSync(sample,html);
});
