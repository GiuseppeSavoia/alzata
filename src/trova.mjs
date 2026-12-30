// Da un tocco sul centro del disco, o sulla punta del bilanciere, al bordo del disco.
// Niente browser: entrano i pixel dell'immagine e il punto toccato, esce il riquadro attorno al disco.
// Un disco si riconosce così: subito dentro il bordo il colore è lo stesso per tutto il giro, subito fuori cambia.

const RAGGIO = 24;                       // a ogni misura provata l'immagine si riporta a un disco di questo raggio
const PASSO = 1.1;                       // tra una misura provata e la successiva
const FORME = [1, 0.9, 0.78, 0.64, 0.5, 0.38];                 // larghezza su altezza: 1 di lato, meno se visto di sbieco
const SICURO = 0.45;                     // sotto questo voto il disco non c'è, o non si distingue dallo sfondo
const MANICO = 1.9;                      // la punta sporge dal disco fino a 42 cm, cioè 1,9 raggi: di sbieco si vede tutta di fianco
const giro = (n) => Array.from({ length: n }, (_, i) => [Math.cos(2 * Math.PI * (i + 0.5) / n), Math.sin(2 * Math.PI * (i + 0.5) / n)]);
const POCHI = giro(24), TANTI = giro(72);

// L'immagine attorno a (x, y), con `scala` pixel nuovi per ogni pixel vecchio.
function zona({ pixel, largo: W, alto: H }, x, y, scala, mezzoLargo, mezzoAlto) {
  const colonne = 2 * mezzoLargo + 1, righe = 2 * mezzoAlto + 1, rgb = new Float32Array(3 * colonne * righe), n = Math.min(4, Math.max(1, Math.round(1 / scala)));
  for (let r = 0; r < righe; r++) {
    for (let c = 0; c < colonne; c++) {
      const q = 3 * (r * colonne + c);
      for (let a = 0; a < n; a++) {
        for (let b = 0; b < n; b++) {
          const X = Math.min(W - 1, Math.max(0, Math.round(x + (c - mezzoLargo + (a + 0.5) / n - 0.5) / scala)));
          const Y = Math.min(H - 1, Math.max(0, Math.round(y + (r - mezzoAlto + (b + 0.5) / n - 0.5) / scala))), i = 4 * (Y * W + X);
          rgb[q] += pixel[i];
          rgb[q + 1] += pixel[i + 1];
          rgb[q + 2] += pixel[i + 2];
        }
      }
      rgb[q] /= n * n;
      rgb[q + 1] /= n * n;
      rgb[q + 2] /= n * n;
    }
  }
  return { rgb, colonne, righe, mezzoLargo, mezzoAlto };
}

// Da 0 a 1, quanto l'ellisse è il bordo di un disco. Un sesto del giro può essere coperto.
const dentro = new Int32Array(72), fuori = new Int32Array(72), voti = new Float32Array(72);
function bordo({ rgb, colonne, righe, mezzoLargo, mezzoAlto }, cx, cy, a, b, punti, largo) {
  const n = punti.length, dove = (k, [cos, sin]) => {
    const c = Math.round(cx + a * k * cos + mezzoLargo), r = Math.round(cy + b * k * sin + mezzoAlto);
    return 3 * (Math.min(righe - 1, Math.max(0, r)) * colonne + Math.min(colonne - 1, Math.max(0, c)));
  };
  let R = 0, G = 0, B = 0;
  for (let i = 0; i < n; i++) {
    const p = dentro[i] = dove(1 - largo, punti[i]);
    fuori[i] = dove(1 + largo, punti[i]);
    R += rgb[p];
    G += rgb[p + 1];
    B += rgb[p + 2];
  }
  R /= n;
  G /= n;
  B /= n;
  for (let i = 0; i < n; i++) {
    const p = dentro[i], q = fuori[i];
    const diverso = Math.hypot(rgb[p] - R, rgb[p + 1] - G, rgb[p + 2] - B), salto = Math.hypot(rgb[p] - rgb[q], rgb[p + 1] - rgb[q + 1], rgb[p + 2] - rgb[q + 2]);
    voti[i] = salto / (salto + 30) / (1 + (diverso / 35) ** 2);
  }
  const ordine = voti.subarray(0, n).sort();
  let somma = 0;
  for (let i = Math.floor(n / 6); i < n; i++) somma += ordine[i];
  return somma / (n - (Math.floor(n / 6)));
}

// `immagine`: { pixel (RGBA), largo, alto }, meglio se di circa 640 pixel di lato lungo.
// Restituisce { x, y, largo, alto, voto }, oppure null se attorno al punto non c'è un bordo abbastanza chiaro.
export function trova(immagine, x, y) {
  // Con il corpo intero nell'inquadratura il disco è alto almeno un decimo dell'immagine.
  const piccolo = immagine.alto * 0.045, grande = Math.min(immagine.largo, immagine.alto) * 0.24;
  const primo = scegli(immagine, x, y, piccolo, grande, PASSO, FORME, MANICO);
  if (!primo) return null;
  // Secondo giro dal centro trovato, a passi più fini: così il risultato non dipende da dove è caduto il dito.
  const r = primo.alto / 2, forma = primo.largo / primo.alto;
  return scegli(immagine, primo.x, primo.y, 0.86 * r, 1.2 * r, 1.04, [forma, forma * 0.92, Math.min(1, forma * 1.08)], 0) ?? primo;
}

function scegli(immagine, x, y, piccolo, grande, passo, forme, manico) {
  const trovati = [];
  for (let raggio = piccolo; raggio <= grande; raggio *= passo) {
    const scala = RAGGIO / raggio, z = zona(immagine, x, y, scala, Math.ceil(RAGGIO * (manico ? 3.1 : 1.6)), Math.ceil(RAGGIO * 1.6));
    let meglio = { voto: -1 };
    for (const forma of forme) {
      const lontano = RAGGIO * (0.25 + manico * Math.sqrt(1 - forma ** 2)), su = (manico ? 0.375 : 0.2) * RAGGIO;
      for (let cy = -su; cy <= su; cy += 1.5) {
        for (let cx = -lontano; cx <= lontano; cx += 2) {
          const voto = bordo(z, cx, cy, RAGGIO * forma, RAGGIO, POCHI, 0.08);
          if (voto > meglio.voto) meglio = { voto, cx, cy, a: RAGGIO * forma, b: RAGGIO };
        }
      }
    }
    const { voto, cx, cy, a, b } = rifinisci(z, meglio);
    trovati.push({ x: x + cx / scala, y: y + cy / scala, largo: 2 * a / scala, alto: 2 * b / scala, voto });
  }
  const massimo = Math.max(...trovati.map((t) => t.voto));
  if (!(massimo > SICURO)) return null;
  // Dentro un disco ci sono altri cerchi netti: il mozzo, le scritte, lo smusso. Vale il più grande, e tra i suoi vicini il più netto.
  const netti = trovati.filter((t) => t.voto >= 0.9 * massimo), larga = Math.max(...netti.map((t) => t.alto));
  return netti.filter((t) => t.alto > 0.92 * larga).reduce((m, t) => (t.voto > m.voto ? t : m));
}

const MOSSE = [[1, 0, 0, 0], [-1, 0, 0, 0], [0, 1, 0, 0], [0, -1, 0, 0], [0, 0, 1, 0], [0, 0, -1, 0], [0, 0, 0, 1], [0, 0, 0, -1], [0, 1, 0, 1], [0, -1, 0, 1], [0, 1, 0, -1], [0, -1, 0, -1], [1, 0, 1, 0], [-1, 0, 1, 0], [1, 0, -1, 0], [-1, 0, -1, 0]];
function rifinisci(z, { cx, cy, a, b }) {
  let voto = bordo(z, cx, cy, a, b, TANTI, 0.05);
  for (const passo of [1, 0.5]) {
    for (let volte = 0, mosso = true; mosso && volte < 10; volte++) {
      mosso = false;
      for (const [dx, dy, da, db] of MOSSE) {
        const A = a + da * passo, B = b + db * passo;
        if (A > 1.03 * B || A < 0.3 * B) continue;
        const v = bordo(z, cx + dx * passo, cy + dy * passo, A, B, TANTI, 0.05);
        if (v > voto) { voto = v; cx += dx * passo; cy += dy * passo; a = A; b = B; mosso = true; }
      }
    }
  }
  return { voto, cx, cy, a, b };
}
