import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trova } from '../src/trova.mjs';

const LARGO = 640, ALTO = 360;
const caso = (seme) => () => { seme = seme * 16807 % 2147483647; return seme / 2147483647; };

// Una palestra finta: muro a macchie, pavimento, e un disco con mozzo, anello di scritte e manicotto che sporge.
function scena({ x = 330, y = 215, raggio = 50, forma = 0.8, colore = [35, 35, 38], muro = 120, manico = 60 }) {
  const pixel = new Uint8ClampedArray(4 * LARGO * ALTO), r = caso(5), macchie = Array.from({ length: 40 * 24 }, () => (r() - 0.5) * 70);
  for (let Y = 0; Y < ALTO; Y++) {
    for (let X = 0; X < LARGO; X++) {
      const d = Math.hypot((X - x) / (raggio * forma), (Y - y) / raggio), base = Y > 262 ? muro * 0.6 : muro + macchie[(Y >> 4) * 40 + (X >> 4)];
      let c = [base, base * 0.95, base * 0.85];
      if (d < 1) c = d < 0.2 ? [150, 150, 150] : d > 0.55 && d < 0.75 && Math.sin(9 * Math.atan2(Y - y, X - x)) > 0 ? [205, 205, 200] : colore;
      if (X > x && X < x + manico && Math.abs(Y - y) < 5) c = [170, 170, 175];
      pixel.set(c.map((v) => v + (r() - 0.5) * 14), 4 * (Y * LARGO + X));
    }
  }
  return { pixel, largo: LARGO, alto: ALTO };
}

test('basta un tocco vicino al centro, o sulla punta del bilanciere', () => {
  for (const s of [{}, { forma: 1, manico: 0 }, { forma: 0.55, manico: 70 }, { raggio: 34, manico: 40 }, { raggio: 75, y: 187, manico: 80 }, { colore: [150, 25, 30] }, { colore: [215, 215, 210], muro: 70 }]) {
    const { x = 330, y = 215, raggio = 50, manico = 60 } = s, immagine = scena(s);
    for (const [dx, dy] of [[0, 0], [6, -5], [-5, 6], ...(manico ? [[manico - 3, 2]] : [])]) {
      const o = trova(immagine, x + dx, y + dy), dove = `${JSON.stringify(s)}, tocco spostato di ${dx},${dy}`;
      assert.ok(o, `non trovato: ${dove}`);
      assert.ok(Math.abs(o.alto / (2 * raggio) - 1) < 0.08, `alto ${o.alto.toFixed(0)} invece di ${2 * raggio}: ${dove}`);
      assert.ok(Math.hypot(o.x - x, o.y - y) < 0.12 * raggio, `centro sbagliato: ${dove}`);
    }
  }
});

test('sul pavimento e su un muro liscio non trova niente', () => {
  assert.equal(trova(scena({}), 90, 315), null);
  assert.equal(trova({ pixel: new Uint8ClampedArray(4 * LARGO * ALTO).fill(90), largo: LARGO, alto: ALTO }, 300, 200), null);
});
