// Insegue il disco del bilanciere, e lo sfondo per sapere se si muove la camera.
// Niente browser: i pixel li dà `ritaglia(x, y, largo, alto, colonne, righe)`, un numero per pixel.

const BUONO = 0.5;        // somiglianza minima, da -1 a 1
const ORIGINE = 0.35;     // e almeno così al disco indicato all'inizio: se no si sta seguendo altro

// Cerca in una finestra il posto che somiglia di più al modello.
// `dentro` sono i punti del modello che contano, come [riga, colonna].
function cerca(finestra, modello, dentro, margine) {
  const { colonne, pixel } = finestra, n = dentro.length;
  const voto = (dx, dy) => {
    if (Math.abs(dx) > margine || Math.abs(dy) > margine) return -1;
    let somma = 0, quadrati = 0, insieme = 0;
    for (let i = 0; i < n; i++) {
      const v = pixel[(dentro[i][0] + margine + dy) * colonne + dentro[i][1] + margine + dx];
      somma += v;
      quadrati += v * v;
      insieme += modello[i] * v;
    }
    const varia = quadrati - somma * somma / n;
    return varia > n ? insieme / Math.sqrt(varia) : -1;       // zona uniforme: non dice niente
  };
  let meglio = { voto: -1, dx: 0, dy: 0 };
  const prova = (dx, dy) => { const v = voto(dx, dy); if (v > meglio.voto) meglio = { voto: v, dx, dy }; };
  for (let dy = -margine; dy <= margine; dy += 2) for (let dx = -margine; dx <= margine; dx += 2) prova(dx, dy);
  const { dx: cx, dy: cy } = meglio;
  for (let dy = cy - 1; dy <= cy + 1; dy++) for (let dx = cx - 1; dx <= cx + 1; dx++) prova(dx, dy);

  // Meglio del singolo pixel: il vertice della parabola tra il punto migliore e i due vicini.
  const { voto: v, dx, dy } = meglio;
  const vertice = (prima, dopo) => (prima < 0 || dopo < 0 || prima + dopo >= 2 * v ? 0 : 0.5 * (prima - dopo) / (prima + dopo - 2 * v));
  return { voto: v, dx, dy, fx: dx + vertice(voto(dx - 1, dy), voto(dx + 1, dy)), fy: dy + vertice(voto(dx, dy - 1), voto(dx, dy + 1)) };
}

// Il pezzo di finestra spostato di (dx, dy), anche di frazioni di pixel: arrotondando, l'errore si accumulerebbe.
function estrai({ colonne, pixel }, dentro, margine, dx, dy) {
  const x0 = Math.floor(dx), y0 = Math.floor(dy), a = dx - x0, b = dy - y0;
  const preso = (r, c) => pixel[Math.min(pixel.length / colonne - 1, Math.max(0, r)) * colonne + Math.min(colonne - 1, Math.max(0, c))];
  return Float32Array.from(dentro, ([r, c]) => {
    const y = r + margine + y0, x = c + margine + x0;
    return (1 - b) * ((1 - a) * preso(y, x) + a * preso(y, x + 1)) + b * ((1 - a) * preso(y + 1, x) + a * preso(y + 1, x + 1));
  });
}

// Media zero e lunghezza uno: così il confronto non dipende da quanta luce c'è.
function norma(valori) {
  let media = 0, lunga = 0;
  for (const v of valori) media += v;
  media /= valori.length;
  for (const v of valori) lunga += (v - media) ** 2;
  lunga = Math.sqrt(lunga) || 1;
  return Float32Array.from(valori, (v) => (v - media) / lunga);
}

const simili = (a, b) => a.reduce((somma, v, i) => somma + v * b[i], 0);

export class Disco {
  static RAGGIO = 20;     // raggio del disco dopo il rimpicciolimento, in pixel
  static BORDO = 1.15;    // quanto sfondo attorno al disco entra nel confronto
  static PASSO = 15;      // quanto può spostarsi tra due fotogrammi, in pixel rimpiccioliti (circa 17 cm)

  // Il riquadro disegnato attorno al disco: centro e lati, in pixel del video.
  constructor({ x, y, largo, alto }) {
    Object.assign(this, { x, y, vx: 0, vy: 0, giro: 0, tempo: null, persi: 0, primo: null, ultimo: null });
    this.scala = 2 * Disco.RAGGIO / alto;
    this.colonne = Math.max(9, Math.round(largo * this.scala * Disco.BORDO)) | 1;
    this.righe = Math.max(9, Math.round(alto * this.scala * Disco.BORDO)) | 1;
    this.dentro = [];
    for (let r = 0; r < this.righe; r++) {
      for (let c = 0; c < this.colonne; c++) if (this.#u(c) ** 2 + this.#v(r) ** 2 <= 1) this.dentro.push([r, c]);
    }
  }

  #u(c) { return (c + 0.5) / this.colonne * 2 - 1; }
  #v(r) { return (r + 0.5) / this.righe * 2 - 1; }

  // Dove si trova adesso, oppure null se in questo fotogramma non si riconosce.
  segui(ritaglia, tempo) {
    if (!this.primo) {
      this.primo = this.#finestra(ritaglia, this.x, this.y, 0);
      this.ultimo = this.#girato(0);
      this.tempo = tempo;
      return { x: this.x, y: this.y, simile: 1 };
    }
    const dt = tempo - this.tempo, attesaX = this.x + this.vx * dt, attesaY = this.y + this.vy * dt;
    const margine = Math.round(Math.min(3, 1 + this.persi / 4) * Disco.PASSO);
    const finestra = this.#finestra(ritaglia, attesaX, attesaY, margine);
    const primo = this.#girato(this.giro);
    const trovato = cerca(finestra, norma(primo.map((v, i) => v + this.ultimo[i])), this.dentro, margine);
    if (trovato.voto < BUONO) return this.#perso();

    // Salendo il disco ruota, e le scritte con lui: si tiene l'angolo a cui somiglia di più a com'era all'inizio.
    const ora = norma(estrai(finestra, this.dentro, margine, trovato.fx, trovato.fy));
    let meglio = simili(primo, ora);
    const giro = this.giro;
    for (const passo of [-0.24, -0.12, -0.05, 0.05, 0.12, 0.24]) {
      const voto = simili(this.#girato(giro + passo), ora);
      if (voto > meglio) { meglio = voto; this.giro = giro + passo; }
    }
    if (meglio < ORIGINE) return this.#perso();
    this.ultimo = norma(this.ultimo.map((v, i) => 0.7 * v + 0.3 * ora[i]));

    const x = attesaX + trovato.fx / this.scala, y = attesaY + trovato.fy / this.scala;
    if (this.persi === 0) {
      this.vx = 0.5 * this.vx + 0.5 * (x - this.x) / dt;
      this.vy = 0.5 * this.vy + 0.5 * (y - this.y) / dt;
    }
    Object.assign(this, { x, y, tempo, persi: 0 });
    return { x, y, simile: meglio };
  }

  #perso() {
    // Passato un po', può tornare girato in qualsiasi modo e con un'altra luce: si riparte da com'era.
    if (++this.persi === 5) this.ultimo = this.#girato(this.giro);
    this.vx = this.vy = 0;
    return null;
  }

  #finestra(ritaglia, x, y, margine) {
    const colonne = this.colonne + 2 * margine, righe = this.righe + 2 * margine;
    const largo = colonne / this.scala, alto = righe / this.scala;
    return { colonne, pixel: ritaglia(x - largo / 2, y - alto / 2, largo, alto, colonne, righe) };
  }

  // Il disco com'era all'inizio, girato attorno al centro. Visto di sbieco è un'ellisse: si gira sul cerchio.
  #girato(giro) {
    const { colonne, pixel } = this.primo, cos = Math.cos(giro), sin = Math.sin(giro);
    return norma(Float32Array.from(this.dentro, ([r, c]) => {
      const u = this.#u(c), v = this.#v(r);
      const x = Math.min(this.colonne - 1.001, Math.max(0, ((u * cos + v * sin) + 1) / 2 * this.colonne - 0.5));
      const y = Math.min(this.righe - 1.001, Math.max(0, ((v * cos - u * sin) + 1) / 2 * this.righe - 0.5));
      const x0 = x | 0, y0 = y | 0, a = x - x0, b = y - y0, k = y0 * colonne + x0;
      return (1 - b) * ((1 - a) * pixel[k] + a * pixel[k + 1]) + b * ((1 - a) * pixel[k + colonne] + a * pixel[k + colonne + 1]);
    }));
  }
}

// Di quanto si è spostata l'immagine perché si muove la camera: la mediana di sei riquadri lungo i bordi.
export class Sfondo {
  static LATO = 25;
  static MARGINE = 8;

  constructor(largo, alto) {
    this.scala = 320 / largo;
    const lato = Sfondo.LATO / this.scala;
    this.pezzi = [0.13, 0.42, 0.7].flatMap((y) => [0.06, 0.94].map((x) => ({
      x: Math.min(largo - lato / 2, Math.max(lato / 2, x * largo)), y: y * alto, modello: null, dx: 0, dy: 0,
    })));
    this.dentro = Array.from({ length: Sfondo.LATO ** 2 }, (_, i) => [Math.floor(i / Sfondo.LATO), i % Sfondo.LATO]);
    this.x = this.y = 0;
  }

  segui(ritaglia) {
    const { LATO, MARGINE } = Sfondo, lato = LATO + 2 * MARGINE, largo = lato / this.scala, mossi = [];
    for (const p of this.pezzi) {
      const finestra = { colonne: lato, pixel: ritaglia(p.x - largo / 2, p.y - largo / 2, largo, largo, lato, lato) };
      const t = p.modello && cerca(finestra, p.modello, this.dentro, MARGINE);
      if (t && t.voto > 0.8) {
        mossi.push({ x: t.fx - p.dx, y: t.fy - p.dy });
        p.dx = t.fx;
        p.dy = t.fy;
      }
      // Si riparte da un'immagine fresca solo quando serve: così a camera ferma l'errore non si accumula.
      if (!t || t.voto <= 0.8 || Math.max(Math.abs(p.dx), Math.abs(p.dy)) > MARGINE / 2) {
        p.modello = norma(estrai(finestra, this.dentro, MARGINE, 0, 0));
        p.dx = p.dy = 0;
      }
    }
    if (mossi.length >= 2) {
      const meta = (k) => { const v = mossi.map((m) => m[k]).sort((a, b) => a - b), h = v.length >> 1; return v.length % 2 ? v[h] : (v[h - 1] + v[h]) / 2; };
      this.x += meta('x') / this.scala;
      this.y += meta('y') / this.scala;
    }
    return { x: this.x, y: this.y };
  }
}
