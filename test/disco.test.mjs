import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Disco, Sfondo } from '../src/disco.mjs';

const rumore = (x, y) => { const s = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453; return s - Math.floor(s); };
// Uno sfondo morbido ma mai uguale, e un disco con una scritta su un lato solo: se gira si vede.
const muro = (x, y) => {
  const a = Math.floor(x / 9), b = Math.floor(y / 9), u = x / 9 - a, v = y / 9 - b;
  return 40 + 60 * ((1 - v) * ((1 - u) * rumore(a, b) + u * rumore(a + 1, b)) + v * ((1 - u) * rumore(a, b + 1) + u * rumore(a + 1, b + 1)));
};
function scena({ x, y, raggio = 60, stretto = 1, giro = 0, camera = 0, coperto = false, luce = 1 }) {
  return (px, py) => {
    const dx = (px - x) / (raggio * stretto), dy = (py - y) / raggio, r = Math.hypot(dx, dy);
    if (r > 1) return luce * muro(px, py - camera);
    if (coperto) return luce * muro(px * 1.7 + 500, py * 1.3);
    const angolo = Math.atan2(dy, dx) - giro;
    if (r < 0.15) return luce * 200;
    return luce * (r > 0.55 && r < 0.8 && Math.cos(angolo) > 0.3 ? 220 : 120);
  };
}
const guarda = (colore) => (x, y, largo, alto, colonne, righe) => Float32Array.from({ length: colonne * righe }, (_, i) =>
  colore(x + (i % colonne + 0.5) * largo / colonne, y + (Math.floor(i / colonne) + 0.5) * alto / righe));

test('segue un disco che sale, ruota e cambia luce, entro 5 mm (l’1% di un’alzata)', () => {
  for (const stretto of [1, 0.6]) {
    const disco = new Disco({ x: 400, y: 500, largo: 120 * stretto, alto: 120 });
    let peggio = 0;
    for (let i = 0; i <= 60; i++) {
      const y = 500 - 130 * (1 - Math.cos(Math.PI * i / 60)) / 1;          // 260 px = quasi un metro in 2 secondi
      const p = disco.segui(guarda(scena({ x: 400 + 6 * Math.sin(i / 9), y, stretto, giro: i * 0.05, luce: 1 - i / 200 })), i / 30);
      assert.ok(p, `perso al fotogramma ${i}`);
      peggio = Math.max(peggio, Math.abs(p.y - y));
    }
    assert.ok(peggio * 0.45 / 120 < 0.005, `errore massimo ${(peggio * 450 / 120).toFixed(1)} mm`);
  }
});

test('se qualcosa copre il disco lo dice, e poi lo ritrova', () => {
  const disco = new Disco({ x: 400, y: 500, largo: 120, alto: 120 });
  for (let i = 0; i < 10; i++) assert.ok(disco.segui(guarda(scena({ x: 400, y: 500 })), i / 30));
  for (let i = 10; i < 25; i++) assert.equal(disco.segui(guarda(scena({ x: 400, y: 500, coperto: true })), i / 30), null);
  let p;
  for (let i = 25; i < 28; i++) p = disco.segui(guarda(scena({ x: 400, y: 490 })), i / 30);
  assert.ok(p && Math.abs(p.y - 490) < 1);
});

test('la camera ferma resta ferma, quella che si muove viene misurata', () => {
  const ferma = new Sfondo(960, 540), mossa = new Sfondo(960, 540);
  let a, b;
  for (let i = 0; i <= 90; i++) {
    a = ferma.segui(guarda(scena({ x: 480, y: 400 - i })));
    b = mossa.segui(guarda(scena({ x: 480, y: 300, camera: 40 * Math.sin(i / 30) })));
  }
  assert.ok(Math.abs(a.y) < 0.01);
  assert.ok(Math.abs(b.y - 40 * Math.sin(3)) < 2, `misurati ${b.y.toFixed(1)} px`);
});
