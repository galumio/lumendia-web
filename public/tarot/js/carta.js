let imagenesActivas = false;
export function configurarCartas(datos) { imagenesActivas = datos.imagenes_activas === true; }
export function dibujarCarta(carta, { bocaArriba = false } = {}) {
  const raiz = document.createElement('span');
  raiz.className = `carta${bocaArriba ? ' arriba' : ''}`;
  const giro = document.createElement('span');
  giro.className = 'carta-giro';
  const dorso = document.createElement('span');
  dorso.className = 'carta-dorso';
  // Marca propia, no copy editorial.
  dorso.textContent = 'Lumendia';
  const frente = document.createElement('span');
  frente.className = 'carta-frente';
  for (const [clase, texto] of [['numero', carta.numero], ['ornamento', ''], ['nombre', carta.nombre]]) {
    const nodo = document.createElement('span'); nodo.className = clase; nodo.textContent = texto; frente.append(nodo);
  }
  if (imagenesActivas && carta.imagen) {
    const img = document.createElement('img');
    img.alt = carta.nombre;
    img.src = new URL(carta.imagen, new URL('/tarot/', location.origin)).href;
    img.onerror = () => img.remove();
    frente.append(img);
  }
  giro.append(dorso, frente); raiz.append(giro);
  return raiz;
}
