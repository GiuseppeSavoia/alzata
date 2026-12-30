// Dalle posizioni del corpo e del disco alle ripetizioni, con esito e velocità.
// Niente browser: entrano punti in pixel e tempi in secondi, escono ripetizioni.
// Le cause di alzata nulla sono quelle del regolamento IPF in vigore dal 1° marzo 2026, punti 4.1.1 (squat) e 4.3.1 (stacco).

export const REGOLE = {
  disco: 0.45,            // diametro del disco da 20 kg, in metri
  liscia: 0.12,           // s prima e dopo su cui si calcola la velocità
  inversione: 0.10,       // m: di quanto deve tornare indietro il bilanciere perché sia un cambio di direzione
  corsa: 0.25,            // m: meno di così non è una ripetizione
  fermo: 0.06,            // m/s: sotto questa velocità il bilanciere è fermo
  chiusura: 0.3,          // s fermo in alto per contare la ripetizione senza aspettare la discesa
  giudizio: 1,            // s in alto entro cui ginocchia e busto possono finire di distendersi
  ridiscesa: 0.02,        // m: quanto può scendere durante la salita prima che sia un errore
  rimbalzo: 0.03,         // m: nella buca, quanto deve risalire e poi riscendere perché sia un doppio rimbalzo
  disteso: 150,           // gradi di ginocchia e anche in alto: da qui in su sono distese. Su gambe dritte se ne misurano da 153 a 180
  piegato: 135,           // sotto, no. In mezzo decide l'occhio
  sotto: 0.02,            // m: anca sotto il ginocchio almeno così = sotto il parallelo
  sopra: 0.04,            // m: anca sopra il ginocchio più di così = alta. In mezzo: al limite
  spalle: 0.10,           // m: in alto nello stacco, spalle davanti al bilanciere più di così = dubbio. Basta un telefono storto di 5° per sbagliare di 5 cm
  laterale: 0.45,         // larghezza delle spalle rispetto al busto: oltre, la ripresa è di tre quarti e la profondità non si giudica
  fronte: 0.6,            // oltre, si è quasi di fronte: ginocchia, anche e profondità non si vedono
};

const NASO = 0, SPALLE = [11, 12], POLSI = [15, 16], ANCHE = [23, 24], GINOCCHIA = [25, 26], CAVIGLIE = [27, 28], TALLONI = [29, 30], PUNTE = [31, 32];
// Dal naso alla caviglia, e dalla spalla all'anca, in frazioni della statura.
const NASO_CAVIGLIA = 0.87, BUSTO = 0.29;

const lontano = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);
const mezzo = (p, q) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });

function angolo(a, b, c) {
  const u = Math.atan2(a.y - b.y, a.x - b.x) - Math.atan2(c.y - b.y, c.x - b.x);
  const gradi = Math.abs(u) * 180 / Math.PI;
  return gradi > 180 ? 360 - gradi : gradi;
}

// Le misure di un fotogramma. I punti sono i 33 di MediaPipe, in pixel, con `v` = quanto sono visibili.
export function misura(punti) {
  const visto = (k) => punti[ANCHE[k]].v + punti[GINOCCHIA[k]].v + punti[CAVIGLIE[k]].v;
  const lato = visto(0) >= visto(1) ? 0 : 1;            // il lato verso la camera
  const spalla = punti[SPALLE[lato]], anca = punti[ANCHE[lato]], ginocchio = punti[GINOCCHIA[lato]], caviglia = punti[CAVIGLIE[lato]];
  const spalle = mezzo(punti[SPALLE[0]], punti[SPALLE[1]]), anche = mezzo(punti[ANCHE[0]], punti[ANCHE[1]]);
  const [p, q] = [punti[POLSI[0]], punti[POLSI[1]]];
  const polsi = Math.abs(p.v - q.v) > 0.4 ? (p.v > q.v ? p : q) : mezzo(p, q);
  const busto = lontano(spalle, anche) || 1;
  const piede = mezzo(punti[PUNTE[0]], punti[PUNTE[1]]).x - mezzo(punti[TALLONI[0]], punti[TALLONI[1]]).x;     // dice da che parte guarda
  return {
    busto,
    polsi: polsi.y,
    statura: (punti[CAVIGLIE[0]].y + punti[CAVIGLIE[1]].y) / 2 - punti[NASO].y,
    mani: (polsi.y - spalle.y) / busto,                 // circa 0 con le mani alle spalle, oltre 0,7 con le braccia distese
    ginocchio: angolo(anca, ginocchio, caviglia),
    anca: angolo(spalla, anca, ginocchio),
    affondo: anca.y - ginocchio.y,                      // positivo: anca più in basso del ginocchio
    davanti: Math.abs(piede) > 0.15 * busto ? Math.sign(piede) * (spalle.x - polsi.x) : NaN,       // spalle oltre le mani, in pixel
    laterale: Math.abs(punti[SPALLE[0]].x - punti[SPALLE[1]].x) / busto,
    sicuro: visto(lato) / 3,
  };
}

const mediana = (valori) => {
  const v = valori.filter(Number.isFinite).sort((a, b) => a - b);
  return v.length ? (v[(v.length - 1) >> 1] + v[v.length >> 1]) / 2 : NaN;
};

// Il più piccolo e il più grande tra i numeri veri; NaN se non ce n'è nessuno.
const estremo = (quale, valori) => { const v = valori.filter(Number.isFinite); return v.length ? quale(...v) : NaN; };
const minimo = (...valori) => estremo(Math.min, valori), massimo = (...valori) => estremo(Math.max, valori);

export class Serie {
  // `disco`: altezza del disco in pixel, se è stato indicato. `statura` in metri serve senza disco. `tipo`: squat, stacco o null.
  constructor({ disco = null, statura = 1.78, tipo = null, regole = REGOLE } = {}) {
    Object.assign(this, { regole, statura, tipo });
    this.metri = disco ? regole.disco / disco : null;   // metri per pixel
    this.conDisco = Boolean(disco);
    this.alto = 0;
    this.grezzi = [];       // { t, y, corpo } con y in pixel, verso l'alto
    this.lisci = [];        // { t, y, v, corpo } in metri e m/s
    this.verso = 0;
    this.min = this.max = null;
    this.primaDiScendere = null;
    this.riprese = [];        // `laterale` di ogni ripetizione: il telefono non si sposta, quindi vale per tutta la serie
    this.contata = false;
    this.ripetizioni = [];
    this.aperta = null;       // la ripetizione contata ma non ancora giudicata del tutto
    this.giudicata = null;    // quella il cui esito è diventato definitivo in questo fotogramma
    this.sottoDaTempo = 0;    // fotogrammi di fila con l'anca sotto il ginocchio
    this.profonda = false;    // vero nel fotogramma in cui la profondità viene raggiunta
  }

  // `punti`: il corpo o null; `disco`: { y } o null; `camera`: di quanto si è spostata in giù l'immagine, in pixel.
  // Restituisce la ripetizione appena finita, se c'è.
  aggiungi(t, punti, disco, camera = 0) {
    this.giudicata = null;
    if (this.grezzi.length && t <= this.grezzi.at(-1).t) return null;
    const corpo = punti ? misura(punti) : null;
    if (corpo && corpo.sicuro > 0.5 && !this.conDisco) this.#stimaScala(corpo);
    const y = this.conDisco ? disco?.y : corpo?.polsi;
    if (y === undefined || !this.metri) return null;
    this.#guardaProfondita(corpo);
    this.grezzi.push({ t, y: camera - y, corpo });
    return this.#liscia();
  }

  // A fine video: gli ultimi fotogrammi, che aspettavano quelli dopo.
  chiudi() {
    let ultima = null;
    while (this.lisci.length < this.grezzi.length) ultima = this.#passo(this.lisci.length) ?? ultima;
    // Il video può finire con il bilanciere ancora in alto: basta che non stia più salendo.
    if (this.verso > 0 && !this.contata && this.lisci.at(-1).v < 2 * this.regole.fermo) ultima = this.#conta() ?? ultima;
    this.aperta = null;
    return ultima;
  }

  // Fotogrammi al secondo davvero misurati.
  get ritmo() { return this.grezzi.length > 1 ? (this.grezzi.length - 1) / (this.grezzi.at(-1).t - this.grezzi[0].t) : 0; }

  // Dal vivo il segnale deve arrivare subito, non a ripetizione finita.
  #guardaProfondita(corpo) {
    const { sotto, laterale } = this.regole;
    const giu = corpo && corpo.mani < 0.5 && corpo.laterale <= laterale && corpo.affondo * this.metri > sotto;
    this.sottoDaTempo = giu ? this.sottoDaTempo + 1 : 0;
    this.profonda = this.sottoDaTempo === 3;
  }

  #stimaScala({ statura, busto, ginocchio, anca }) {
    const intera = ginocchio > 160 && anca > 160 ? statura / NASO_CAVIGLIA : busto / BUSTO;
    this.alto = Math.max(this.alto, intera);
    this.metri = this.statura / this.alto;
  }

  #liscia() {
    let nuova = null;
    while (this.lisci.length < this.grezzi.length
        && this.grezzi.at(-1).t - this.grezzi[this.lisci.length].t >= this.regole.liscia) {
      nuova = this.#passo(this.lisci.length) ?? nuova;
    }
    return nuova;
  }

  // Altezza e velocità nel punto i: la parabola che passa meglio tra i punti vicini.
  #passo(i) {
    const { t, corpo } = this.grezzi[i], largo = this.regole.liscia;
    let da = i, a = i;
    while (da > 0 && t - this.grezzi[da - 1].t <= largo) da--;
    while (a + 1 < this.grezzi.length && this.grezzi[a + 1].t - t <= largo) a++;
    // Telefono lento o fotogrammi persi: servono comunque cinque punti, si prendono i più vicini.
    while (a - da < 4 && (da > 0 || a + 1 < this.grezzi.length)) {
      const prima = da > 0 ? t - this.grezzi[da - 1].t : Infinity, dopo = a + 1 < this.grezzi.length ? this.grezzi[a + 1].t - t : Infinity;
      if (prima <= dopo) da--; else a++;
    }
    let n = 0, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
    for (let k = da; k <= a; k++) {
      const x = this.grezzi[k].t - t, y = this.grezzi[k].y;
      n++; s1 += x; s2 += x * x; s3 += x ** 3; s4 += x ** 4; y0 += y; y1 += x * y; y2 += x * x * y;
    }
    const det = n * (s2 * s4 - s3 * s3) - s1 * (s1 * s4 - s2 * s3) + s2 * (s1 * s3 - s2 * s2);
    let y = y0 / n, v = 0;
    if (n >= 3 && Math.abs(det) > 1e-18) {
      y = (y0 * (s2 * s4 - s3 * s3) - s1 * (y1 * s4 - s3 * y2) + s2 * (y1 * s3 - s2 * y2)) / det;
      v = (n * (y1 * s4 - s3 * y2) - y0 * (s1 * s4 - s3 * s2) + s2 * (s1 * y2 - y1 * s2)) / det;
    }
    this.lisci.push({ t, y: y * this.metri, v: v * this.metri, corpo });
    this.#rivedi(this.lisci[i]);
    return this.#segui(i);
  }

  // Il bilanciere si ferma un attimo prima che il corpo sia del tutto dritto, e con pochi fotogrammi al secondo i punti
  // arrivano in ritardo: si conta subito, ma l'esito può ancora migliorare finché il peso resta in alto.
  #rivedi({ t, y, corpo }) {
    const r = this.aperta;
    if (!r) return;
    if (t - r.fine > this.regole.giudizio || y < r.quota - 0.05) {
      this.aperta = null;
      this.giudicata = r;
    } else if (corpo) {
      r.ginocchio = massimo(r.ginocchio, corpo.ginocchio);
      r.anca = massimo(r.anca, corpo.anca);
      r.davanti = minimo(r.davanti, corpo.davanti * this.metri);
      Object.assign(r, giudica(r, this.regole));
    }
  }

  // Cerca i punti in cui il bilanciere cambia verso. Una ripetizione è una salita: da un minimo a un massimo.
  #segui(i) {
    const ora = this.lisci[i], { inversione, corsa, fermo, chiusura } = this.regole;
    this.min ??= i;
    this.max ??= i;
    if (this.verso <= 0 && ora.y < this.lisci[this.min].y) this.min = i;
    if (this.verso >= 0 && ora.y > this.lisci[this.max].y) this.max = i;

    if (this.verso <= 0 && ora.y > this.lisci[this.min].y + inversione) {
      this.verso = 1;
      this.max = i;
      this.contata = false;
    } else if (this.verso >= 0 && ora.y < this.lisci[this.max].y - inversione) {
      const finita = this.verso > 0 && !this.contata ? this.#conta() : null;
      this.verso = -1;
      this.primaDiScendere = this.max;
      this.min = i;
      return finita;
    }
    if (this.verso > 0 && !this.contata && Math.abs(ora.v) < fermo
        && this.lisci[this.max].y - this.lisci[this.min].y >= corsa) {
      let da = i;
      while (da > this.min && Math.abs(this.lisci[da - 1].v) < fermo) da--;
      if (ora.t - this.lisci[da].t >= chiusura && ora.y > this.lisci[this.max].y - 0.05) return this.#conta();
    }
    return null;
  }

  #conta() {
    const { corsa, fermo } = this.regole, l = this.lisci;
    const basso = l[this.min].y, alto = l[this.max].y, tutta = alto - basso;
    if (tutta < corsa) return null;
    // La salita vera: da quando si stacca a quando si ferma in alto.
    let da = this.max, a;
    while (da > this.min && l[da].y > basso + 0.5 * tutta) da--;
    for (a = da; l[a].y < alto - 0.05 * tutta;) a++;
    // Indietro fino a quando era fermo: a terra il bilanciere può anche aspettare a lungo.
    const staccato = (i) => {
      let prima = i;
      while (prima > this.min && l[i].t - l[prima].t < 0.25) prima--;
      return l[i].y - l[prima].y < 0.01;
    };
    while (da > this.min && !(l[da].y < basso + 0.35 * tutta && staccato(da))) da--;
    while (a < this.max && l[a + 1].v > fermo / 2) a++;

    const salita = l.slice(da, a + 1), corpi = salita.map((p) => p.corpo).filter(Boolean);
    const tipo = this.tipo ?? (mediana(corpi.map((c) => c.mani)) < 0.5 ? 'squat' : 'stacco');
    if (tipo === 'squat' && (this.primaDiScendere === null || l[this.primaDiScendere].y - basso < corsa)) return null;

    let cima = -Infinity, ridiscesa = 0;
    for (const p of salita) {
      cima = Math.max(cima, p.y);
      ridiscesa = Math.max(ridiscesa, cima - p.y);
    }
    const inAlto = l.slice(a).filter((p) => p.corpo && p.t - l[a].t <= this.regole.giudizio && p.y > alto - 0.05).map((p) => p.corpo);
    this.riprese.push(mediana((inAlto.length ? inAlto : corpi).map((c) => c.laterale)));
    const ripetizione = {
      tipo,
      conDisco: this.conDisco,
      numero: this.ripetizioni.length + 1,
      inizio: l[da].t,
      fine: l[a].t,
      quota: alto,
      corsa: l[a].y - l[da].y,
      media: (l[a].y - l[da].y) / (l[a].t - l[da].t),
      picco: Math.max(...salita.map((p) => p.v)),
      ridiscesa,
      ginocchio: massimo(...inAlto.map((c) => c.ginocchio)),
      anca: massimo(...inAlto.map((c) => c.anca)),
      davanti: minimo(...inAlto.map((c) => c.davanti * this.metri)),
      laterale: mediana(this.riprese),
      ...(tipo === 'squat' && { affondo: this.#affondo(), partenza: this.#partenza(), rimbalzo: this.#rimbalzo(a, basso + 0.5 * tutta) }),
    };
    Object.assign(ripetizione, giudica(ripetizione, this.regole));
    this.ripetizioni.push(ripetizione);
    const migliore = Math.max(...this.ripetizioni.map((r) => r.media));
    ripetizione.calo = 1 - ripetizione.media / migliore;
    this.contata = true;
    this.aperta = ripetizione;
    return ripetizione;
  }

  // Quanto sono distese le ginocchia in piedi, prima di scendere.
  #partenza() {
    const l = this.lisci, inizio = this.primaDiScendere, gradi = [];
    for (let i = inizio; i >= 0 && l[inizio].t - l[i].t < 1; i--) gradi.push(l[i].corpo?.ginocchio);
    for (let i = inizio + 1; l[i].y > l[inizio].y - 0.03; i++) gradi.push(l[i].corpo?.ginocchio);
    return massimo(...gradi);
  }

  // Nella buca si risale una volta sola. Si parte dalla discesa: il primo rimbalzo può venire prima del punto più basso.
  #rimbalzo(fine, meta) {
    const { rimbalzo } = this.regole;
    let fondo = Infinity, cima = null, peggio = 0;
    for (let i = this.primaDiScendere; i <= fine; i++) {
      const { y } = this.lisci[i];
      if (y > meta) { if (cima !== null) break; continue; }
      if (cima === null) { fondo = Math.min(fondo, y); if (y > fondo + rimbalzo) cima = y; }
      else { cima = Math.max(cima, y); peggio = Math.max(peggio, cima - y); }
    }
    return peggio;
  }

  // Dalla ripetizione più lenta all'RPE della serie. Senza la scala del disco, o con pochi fotogrammi, la velocità non basta.
  get sforzo() {
    if (!this.conDisco || !this.ripetizioni.length || this.ritmo < 12) return null;
    const lenta = Math.min(...this.ripetizioni.map((r) => r.media));
    return { ...rpe(lenta), lenta, daSquat: this.ripetizioni.every((r) => r.tipo === 'squat') };
  }

  // Il punto più basso dell'anca, in metri rispetto al ginocchio. Mediana di tre: un punto sbagliato non decide.
  #affondo() {
    const vicini = this.lisci.filter((p) => p.corpo && Math.abs(p.t - this.lisci[this.min].t) < 0.35).map((p) => p.corpo.affondo * this.metri);
    let meglio = -Infinity;
    for (let i = 1; i + 1 < vicini.length; i++) meglio = Math.max(meglio, mediana(vicini.slice(i - 1, i + 2)));
    return meglio;
  }
}

// Quante ripetizioni restavano, dalla velocità media (m/s): retta ricavata dalle 276 serie di squat a cedimento di 46 persone
// pubblicate da Jukic e altri (2024, https://osf.io/5ejcp). Lasciando fuori una persona alla volta sbaglia in media di 1,1.
// Oltre quattro ripetizioni di margine la velocità non distingue più: si dice solo «6 o meno».
export function rpe(velocita) {
  const restano = Math.max(0, 14.69 * velocita - 2.98);
  return restano >= 4 ? { valore: 6, oMeno: true } : { valore: Math.round(2 * (10 - restano)) / 2, oMeno: false };
}

const cm = (metri) => Math.round(Math.abs(metri) * 100);

// Esito: buona, limite, nulla, oppure senza (non si può giudicare). È una stima, non un arbitro.
export function giudica(r, regole = REGOLE) {
  // Senza il disco si contano i polsi, e la scala è a occhio: troppo poco per dire valida o nulla.
  if (r.conDisco === false) return { esito: 'senza', motivi: ['non giudicata: serve il disco'] };
  const errori = [], dubbi = [], note = [];
  if (r.rimbalzo > regole.rimbalzo) errori.push('doppio rimbalzo in buca');
  if (r.ridiscesa > regole.ridiscesa) errori.push(`il bilanciere è sceso di ${cm(r.ridiscesa)} cm durante la salita`);
  // Di tre quarti le gambe distese si vedono ancora, la profondità no: anca e ginocchio stanno a distanze diverse dal telefono, e se
  // non è alla loro altezza la prospettiva sposta l'una rispetto all'altro. Su uno squat vero al parallelo dava «12 cm sotto».
  const siVede = Number.isFinite(r.ginocchio), giudicabile = r.laterale <= (r.tipo === 'squat' ? regole.laterale : regole.fronte);
  const chiude = (gradi, che, quando = 'in alto') => {
    if (gradi < regole.piegato) errori.push(`${che} ${quando} (${Math.round(gradi)}°)`);
    else if (gradi < regole.disteso) dubbi.push(`forse ${che} ${quando} (${Math.round(gradi)}°)`);
  };
  if (!siVede) note.push('non giudicata: il corpo non si vede');
  else if (r.laterale > regole.fronte) note.push('non giudicata: la ripresa è quasi di fronte');
  else {
    chiude(r.ginocchio, 'ginocchia non distese');
    if (r.tipo === 'stacco') {
      chiude(r.anca, 'busto non eretto');
      if (r.davanti > regole.spalle) dubbi.push(`forse spalle davanti al bilanciere (${cm(r.davanti)} cm)`);
    } else {
      chiude(r.partenza, 'ginocchia non distese', 'in partenza');
      if (!giudicabile) note.push('profondità non giudicata: la ripresa non è di lato');
      else if (r.affondo > regole.sotto) note.push(`anca ${cm(r.affondo)} cm sotto il ginocchio`);
      else if (r.affondo < -regole.sopra) errori.push(`alta: anca ${cm(r.affondo)} cm sopra il ginocchio`);
      else dubbi.push(`profondità al limite: anca ${cm(r.affondo)} cm ${r.affondo >= 0 ? 'sotto' : 'sopra'} il ginocchio`);
    }
  }
  const esito = errori.length ? 'nulla' : !siVede || !giudicabile ? 'senza' : dubbi.length ? 'limite' : 'buona';
  return { esito, motivi: [...errori, ...dubbi, ...note] };
}
