import assert from 'node:assert/strict';
import { test } from 'node:test';
import { giudica, misura, rpe, Serie } from '../src/alzata.mjs';

const FPS = 30, DISCO = 90;                       // 90 px = 45 cm, quindi 1 m = 200 px
const PX = 200;

// Un omino di lato. `piega` da 0 (in piedi) a 1 (anca `sotto` metri sotto il ginocchio); `mani`: alle spalle o giù.
function omino({ piega = 0, sotto = 0.05, tipo = 'squat', larghe = 0 }) {
  const p = Array.from({ length: 33 }, () => ({ x: 0, y: 0, v: 1 }));
  const metti = (k, x, y) => { for (const [i, lato] of [[k, -1], [k + 1, 1]]) p[i] = { x: x + lato * larghe / 2, y, v: 1 }; };
  const gin = 500 - 0.45 * PX, su = gin - 0.43 * PX, giu = gin + sotto * PX, anca = su + (giu - su) * piega;
  const indietro = Math.sqrt(Math.max(0, (0.43 * PX) ** 2 - (gin - anca) ** 2));
  metti(27, 300, 500);
  metti(25, 300, gin);
  metti(23, 300 - indietro, anca);
  metti(11, 300 - indietro + 0.3 * PX * piega, anca - 0.5 * PX * (1 - 0.2 * piega));
  metti(15, p[11].x, tipo === 'squat' ? p[11].y : p[11].y + 0.6 * PX);
  p[0] = { x: p[11].x, y: p[11].y - 0.25 * PX, v: 1 };
  return p;
}

// Un percorso fatto di tratti [secondi, altezza finale in metri], lisci come un movimento vero.
function percorso(inizio, ...tratti) {
  const y = [];
  let da = inizio;
  for (const [secondi, a] of tratti) {
    const n = Math.round(secondi * FPS);
    for (let i = 0; i < n; i++) y.push(da + (a - da) * (1 - Math.cos(Math.PI * i / n)) / 2);
    da = a;
  }
  return [...y, da];
}

function esegui(altezze, corpo = () => omino({ tipo: 'stacco' }), { camera = () => 0, manca = () => false, tremito = 0 } = {}) {
  const serie = new Serie({ disco: DISCO }), subito = [];
  altezze.forEach((h, i) => {
    const y = 600 - h * PX + camera(i) + tremito * Math.sin(i * 2.4);
    const r = serie.aggiungi(i / FPS, corpo(h, i), manca(i) ? null : { y }, camera(i));
    if (r) subito.push(r);
  });
  serie.chiudi();
  return { r: serie.ripetizioni, subito };
}
const vicino = (a, b, entro, che) => assert.ok(Math.abs(a - b) <= entro, `${che}: ${a} invece di ${b}`);

test('tre stacchi: conteggio, corsa e velocità', () => {
  const { r } = esegui(percorso(0, [1, 0], [1.2, 0.5], [0.6, 0.5], [1, 0], [0.5, 0], [1.5, 0.5], [0.6, 0.5], [1, 0], [0.5, 0], [2, 0.5], [0.6, 0.5], [1, 0], [1, 0]), undefined, { tremito: 0.3 });
  assert.equal(r.length, 3);
  [1.2, 1.5, 2].forEach((secondi, i) => {
    vicino(r[i].corsa, 0.5, 0.02, 'corsa');
    vicino(r[i].media, 0.5 / secondi, 0.12 * 0.5 / secondi, 'velocità media');       // la salita vera esclude i bordi quasi fermi
    vicino(r[i].picco, Math.PI / 2 * 0.5 / secondi, 0.03, 'velocità massima');
    assert.equal(r[i].esito, 'buona');
  });
  vicino(r[2].calo, 0.4, 0.05, 'calo');
});

test('chinarsi e rialzarsi con il bilanciere a terra non conta', () => {
  const { r } = esegui(percorso(0, [10, 0]), (h, i) => omino({ tipo: 'stacco', piega: (1 - Math.cos(i / 15)) / 2 }));
  assert.equal(r.length, 0);
});

test('tocca e riparti: nessuna sosta a terra', () => {
  const { r } = esegui(percorso(0, [0.5, 0], [1, 0.5], [0.8, 0], [1, 0.5], [0.8, 0], [1, 0.5], [0.8, 0]));
  assert.equal(r.length, 3);
});

test('la ripetizione si conta subito in alto, non quando il bilanciere torna giù', () => {
  const { subito } = esegui(percorso(0, [0.5, 0], [1, 0.5], [2, 0.5], [1, 0]));
  assert.equal(subito.length, 1);
  assert.ok(subito[0].fine < 1.6);
});

test('un video che finisce con il bilanciere in alto', () => {
  assert.equal(esegui(percorso(0, [0.5, 0], [1, 0.5], [0.1, 0.5])).r.length, 1);
  assert.equal(esegui(percorso(0, [0.5, 0], [1, 0.5], [0.15, 0.49])).r.length, 1, 'già assestato di un centimetro');
  assert.equal(esegui(percorso(0, [0.5, 0], [1, 0.5]).slice(0, 34)).r.length, 0, 'interrotto a metà salita');
});

test('se scende durante la salita è nulla', () => {
  const { r } = esegui(percorso(0, [0.5, 0], [0.8, 0.3], [0.3, 0.25], [0.8, 0.5], [0.8, 0.5], [1, 0]));
  assert.equal(r.length, 1);
  assert.equal(r[0].esito, 'nulla');
  vicino(r[0].ridiscesa, 0.05, 0.01, 'ridiscesa');
});

test('una salita lentissima e con una sosta è una sola', () => {
  const { r } = esegui(percorso(0, [0.5, 0], [1.5, 0.2], [0.5, 0.2], [2.5, 0.5], [0.8, 0.5], [1, 0]));
  assert.equal(r.length, 1);
  vicino(r[0].corsa, 0.5, 0.03, 'corsa');
});

test('una lunga attesa a terra con la camera che deriva non allunga la salita', () => {
  const quota = percorso(0, [15, 0.07], [1, 0.57], [0.6, 0.57], [1, 0]);
  const { r } = esegui(quota);
  assert.equal(r.length, 1);
  assert.ok(r[0].fine - r[0].inizio < 1.2, `dura ${(r[0].fine - r[0].inizio).toFixed(1)} s`);
});

test('la camera in mano non cambia il risultato', () => {
  const quota = percorso(0, [0.5, 0], [1, 0.5], [0.6, 0.5], [1, 0]);
  const fermo = esegui(quota).r[0], mosso = esegui(quota, undefined, { camera: (i) => 30 * Math.sin(i / 20) }).r[0];
  vicino(mosso.media, fermo.media, 0.001, 'velocità');
});

test('qualche fotogramma senza disco non spezza la ripetizione', () => {
  const { r } = esegui(percorso(0, [0.5, 0], [1.2, 0.5], [0.6, 0.5], [1, 0]), undefined, { manca: (i) => i > 25 && i < 31 });
  assert.equal(r.length, 1);
  vicino(r[0].media, 0.5 / 1.2, 0.06, 'velocità');
});

test('telefono lento o fotogrammi persi: la velocità resta giusta', () => {
  const quota = percorso(0, [1, 0], [1, 0.5], [0.8, 0.5], [1, 0], [0.8, 0], [1.5, 0.5], [0.8, 0.5], [1, 0]);
  const casi = { '15 al secondo': (i) => i % 2, '10 al secondo': (i) => i % 3, '7 al secondo': (i) => i % 4, 'buco di 0,3 s': (i) => i > 40 && i < 50, 'uno sì e uno no a caso': (i) => (i * 7919) % 13 < 6 };
  for (const [nome, salta] of Object.entries(casi)) {
    const serie = new Serie({ disco: DISCO });
    quota.forEach((h, i) => { if (!salta(i)) serie.aggiungi(i / FPS, omino({ tipo: 'stacco' }), { y: 600 - h * PX }); });
    serie.chiudi();
    assert.equal(serie.ripetizioni.length, 2, nome);
    [1, 1.5].forEach((secondi, i) => {
      const r = serie.ripetizioni[i];
      vicino(r.corsa, 0.5, 0.05, `${nome}, corsa`);
      vicino(r.media, 0.5 / secondi, 0.2 * 0.5 / secondi, `${nome}, velocità media`);
      vicino(r.picco, Math.PI / 2 * 0.5 / secondi, 0.15 * 0.8 / secondi, `${nome}, velocità massima`);
    });
  }
});

const squat = (sotto, larghe = 0) => {
  const giu = 0.43 + sotto, quota = percorso(giu, [0.5, giu], [1.2, 0], [1, giu], [0.6, giu], [1.2, 0], [1.1, giu], [0.6, giu]);
  return esegui(quota, (h) => omino({ piega: 1 - h / giu, sotto, larghe })).r;
};

test('squat: riconosciuto da solo, contato e giudicato dalla profondità', () => {
  for (const [sotto, esito] of [[0.06, 'buona'], [0, 'limite'], [-0.1, 'nulla']]) {
    const r = squat(sotto);
    assert.equal(r.length, 2);
    assert.equal(r[0].tipo, 'squat');
    assert.equal(r[0].esito, esito, `${sotto * 100} cm: ${r[0].motivi}`);
    vicino(r[0].affondo, sotto, 0.015, 'profondità');
  }
});

test('il segnale di profondità arriva una volta per ripetizione, e solo se serve', () => {
  const segnali = (sotto) => {
    const serie = new Serie({ disco: DISCO }), giu = 0.43 + sotto;
    return percorso(giu, [0.5, giu], [1.2, 0], [1, giu], [0.6, giu], [1.2, 0], [1.1, giu]).filter((h, i) => {
      serie.aggiungi(i / FPS, omino({ piega: 1 - h / giu, sotto }), { y: 600 - h * PX });
      return serie.profonda;
    }).length;
  };
  assert.equal(segnali(0.06), 2);
  assert.equal(segnali(-0.05), 0);
});

test('squat ripreso di fronte: la profondità non si giudica', () => {
  const [r] = squat(0.06, 0.45 * PX);
  assert.equal(r.esito, 'senza');
});

test('staccare il bilanciere dal supporto non è uno squat', () => {
  assert.equal(esegui(percorso(0, [1, 0], [0.8, 0.3], [2, 0.3]), () => omino({})).r.length, 0);
});

test('il giudizio in chiusura ha una zona di dubbio', () => {
  const base = { tipo: 'stacco', ridiscesa: 0, anca: 175, laterale: 0.2 };
  assert.equal(giudica({ ...base, ginocchio: 172 }).esito, 'buona');
  assert.equal(giudica({ ...base, ginocchio: 142 }).esito, 'limite');
  assert.equal(giudica({ ...base, ginocchio: 128 }).esito, 'nulla');
  assert.equal(giudica({ ...base, ginocchio: NaN }).esito, 'senza');
});

test('si conta subito, ma il busto ha un secondo per finire di raddrizzarsi', () => {
  const quota = percorso(0, [0.5, 0], [1, 0.5], [1.5, 0.5], [1, 0]);
  const conBusto = (dritto) => {
    const serie = new Serie({ disco: DISCO }), esiti = [];
    quota.forEach((h, i) => {
      const p = omino({ tipo: 'stacco' }), piegato = Math.max(0, Math.min(1, dritto - i / FPS)) * 160;     // 160 px = busto piegato di 58°
      for (const k of [11, 12]) p[k] = { ...p[k], x: p[k].x + piegato };
      if (serie.aggiungi(i / FPS, p, { y: 600 - h * PX })) esiti.push(serie.ripetizioni[0].esito);
      if (serie.giudicata) esiti.push(serie.giudicata.esito);
    });
    return esiti;
  };
  assert.deepEqual(conBusto(1), ['buona', 'buona']);
  assert.deepEqual(conBusto(2.7), ['nulla', 'buona']);
  assert.deepEqual(conBusto(9), ['nulla', 'nulla']);
});

test('di fronte non si giudica la chiusura, ma una ridiscesa resta un errore', () => {
  const base = { tipo: 'stacco', ginocchio: 175, anca: 175, laterale: 1 };
  assert.equal(giudica({ ...base, ridiscesa: 0 }).esito, 'senza');
  assert.equal(giudica({ ...base, ridiscesa: 0.05 }).esito, 'nulla');
});

test('senza disco la scala viene dalla statura', () => {
  const serie = new Serie({ statura: 1.8 });
  const piedi = omino({ tipo: 'stacco' });
  serie.aggiungi(0, piedi, null);
  vicino(serie.metri * misura(piedi).statura, 0.87 * 1.8, 0.01, 'dal naso alla caviglia');
});

// Le cause di nullo del regolamento IPF 2026 che si possono vedere da un telefono.
const buona = { tipo: 'squat', ridiscesa: 0, rimbalzo: 0, ginocchio: 175, partenza: 175, anca: 175, laterale: 0.2, affondo: 0.06 };

test('squat: ginocchia distese anche in partenza (4.1.1, punto 3)', () => {
  assert.equal(giudica(buona).esito, 'buona');
  assert.equal(giudica({ ...buona, partenza: 142 }).esito, 'limite');
  assert.equal(giudica({ ...buona, partenza: 125 }).esito, 'nulla');
  const giu = 0.49, quota = percorso(giu, [1, giu], [1.2, 0], [1, giu], [1, giu]);
  const piegate = (h, i) => omino({ piega: Math.max(i < 40 ? 0.45 : 0, 1 - h / giu), sotto: 0.06 });
  assert.match(esegui(quota, piegate).r[0].motivi[0], /in partenza/);
});

test('squat: doppio rimbalzo in buca (4.1.1, punto 2), anche se il secondo fondo è il più basso', () => {
  const giu = 0.49, corpo = (h) => omino({ piega: 1 - h / giu, sotto: 0.06 });
  for (const [su, fondo] of [[0.08, 0], [0.06, 0.015], [0.07, -0.01]]) {
    const { r } = esegui(percorso(giu, [0.5, giu], [1.2, 0], [0.3, su], [0.3, fondo], [1, giu], [0.8, giu]), corpo);
    assert.equal(r.length, 1);
    assert.equal(r[0].esito, 'nulla', `risalita ${su}, secondo fondo ${fondo}`);
    assert.match(r[0].motivi[0], /rimbalzo/);
  }
  const { r } = esegui(percorso(giu, [0.5, giu], [1.2, 0], [0.15, 0.015], [0.15, 0], [1, giu], [0.8, giu]), corpo);
  assert.equal(r[0].esito, 'buona', 'un centimetro e mezzo è il bilanciere che flette');
});

test('stacco: il bilanciere che si assesta mentre le spalle vanno indietro è ammesso (4.3, punto 4)', () => {
  const { r } = esegui(percorso(0, [0.5, 0], [1, 0.5], [0.3, 0.47], [0.8, 0.47], [1, 0]));
  assert.equal(r.length, 1);
  assert.equal(r[0].esito, 'buona');
});

test('stacco: spalle davanti al bilanciere (4.3, punto 2) è un dubbio, mai un nullo da solo', () => {
  const base = { tipo: 'stacco', ridiscesa: 0, ginocchio: 175, anca: 175, laterale: 0.2 };
  assert.equal(giudica({ ...base, davanti: 0.04 }).esito, 'buona');
  assert.equal(giudica({ ...base, davanti: 0.14 }).esito, 'limite');
  assert.equal(giudica({ ...base, davanti: NaN }).esito, 'buona', 'i piedi non si vedono');
  const p = omino({ tipo: 'stacco' });
  for (const k of [31, 32]) p[k] = { x: 330, y: 500, v: 1 };
  for (const k of [29, 30]) p[k] = { x: 295, y: 500, v: 1 };
  for (const k of [11, 12]) p[k].x += 20;
  vicino(misura(p).davanti, 20, 0.1, 'spalle oltre le mani');
  for (const k of [29, 30, 31, 32]) p[k].x = 600 - p[k].x;
  vicino(misura(p).davanti, -20, 0.1, 'girato dall’altra parte');
});

test('di tre quarti lo stacco si giudica, dello squat solo gli errori che si vedono', () => {
  const stacco = { tipo: 'stacco', ridiscesa: 0, ginocchio: 175, anca: 175, davanti: 0 };
  assert.equal(giudica({ ...stacco, laterale: 0.5 }).esito, 'buona');
  assert.equal(giudica({ ...stacco, laterale: 0.7 }).esito, 'senza');
  for (const affondo of [0.12, -0.12]) assert.equal(giudica({ ...buona, laterale: 0.5, affondo }).esito, 'senza');
  assert.equal(giudica({ ...buona, laterale: 0.5, ginocchio: 120 }).esito, 'nulla');
});

test('la luce non cambia da una ripetizione all’altra perché la ripresa è a cavallo del limite', () => {
  const quota = percorso(0, [0.5, 0], ...Array.from({ length: 4 }, () => [[1, 0.5], [0.6, 0.5], [1, 0], [0.5, 0]]).flat());
  // Spalle larghe tra 0,50 e 0,64 del busto, a seconda della ripetizione: in media di tre quarti.
  const { r } = esegui(quota, (h, i) => omino({ tipo: 'stacco', larghe: [50, 64, 50, 55][Math.min(3, Math.floor(i / 93))] }));
  assert.deepEqual(r.map((x) => x.esito), ['buona', 'buona', 'buona', 'buona']);
});

test('RPE: dalla ripetizione più lenta, e niente numeri dove la velocità non distingue', () => {
  assert.deepEqual(rpe(0.1), { valore: 10, oMeno: false });
  assert.equal(rpe(0.23).valore, 9.5);                    // squat a 1RM: 0,23 m/s e RPE 9,6 (Helms 2017)
  assert.equal(rpe(0.34).valore, 8);
  assert.deepEqual(rpe(0.7), { valore: 6, oMeno: true });
  const serie = new Serie({ disco: DISCO }), quota = percorso(0, [0.5, 0], [1.4, 0.5], [0.6, 0.5], [1, 0], [0.5, 0], [2, 0.5], [0.6, 0.5], [1, 0], [0.5, 0], [1.7, 0.5], [0.6, 0.5], [1, 0]);
  quota.forEach((h, i) => serie.aggiungi(i / FPS, omino({ tipo: 'stacco' }), { y: 600 - h * PX }));
  assert.equal(serie.sforzo.lenta, serie.ripetizioni[1].media);
  assert.equal(serie.sforzo.daSquat, false);
  assert.equal(new Serie({ disco: DISCO }).sforzo, null);
});

test('senza disco si conta ma non si giudica: né luci né RPE', () => {
  const serie = new Serie({ statura: 1.8 });
  percorso(0, [0.5, 0], [1, 0.5], [0.3, 0.45], [0.8, 0.5], [0.6, 0.5], [1, 0]).forEach((h, i) => {
    const p = omino({ tipo: 'stacco' });
    for (const k of [15, 16]) p[k].y = 500 - h * PX;
    serie.aggiungi(i / FPS, p, null);
  });
  serie.chiudi();
  assert.equal(serie.ripetizioni.length, 1);
  assert.equal(serie.ripetizioni[0].esito, 'senza');
  assert.match(serie.ripetizioni[0].motivi[0], /serve il disco/);
  assert.equal(serie.sforzo, null);
});
