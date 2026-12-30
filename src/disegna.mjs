// Disegna un fotogramma: video, punti, traccia del bilanciere e numeri. È anche quello che finisce nel video registrato.

export const LUCI = { buona: '#30d158', limite: '#ffc53d', nulla: '#ff4d4f', senza: '#8b9099' };
const SEGNO = '#3ea6ff';
const LATI = [[11, 23, 25, 27], [12, 24, 26, 28]];         // spalla, anca, ginocchio, caviglia

export function disegna(ctx, { largo, alto, video, k, punti, disco, riquadro, traccia, camera, serie, registra }) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (video) ctx.drawImage(video, 0, 0, largo, alto);
  const u = Math.min(largo, alto) / 720;                    // le misure restano leggibili su ogni schermo
  if (punti) corpo(ctx, punti, k, u);
  if (traccia.length > 1) {
    ctx.beginPath();
    // La traccia sta attaccata alla palestra, non allo schermo: se la camera si muove, si muove con lo sfondo.
    traccia.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo']((p.x + camera.x) * k, (p.y + camera.y) * k));
    linea(ctx, SEGNO, 4 * u);
  }
  const giro = disco ?? riquadro;
  if (giro) {
    // Il cerchio serve a controllare che il disco sia quello giusto. Durante la serie basta il punto, finché il disco si vede.
    ctx.beginPath();
    if (!serie || giro.perso) ctx.ellipse(giro.x * k, giro.y * k, Math.abs(giro.largo) * k / 2, Math.abs(giro.alto) * k / 2, 0, 0, 2 * Math.PI);
    linea(ctx, giro.perso ? LUCI.limite : SEGNO, 3 * u, giro.perso ? [10 * u, 8 * u] : []);
    ctx.beginPath();
    ctx.arc(giro.x * k, giro.y * k, (serie ? 9 : 5) * u, 0, 2 * Math.PI);
    ctx.fillStyle = giro.perso ? LUCI.limite : SEGNO;
    ctx.fill();
  }
  if (serie) numeri(ctx, serie, largo, u);
  if (registra) {
    // Una scritta e non un punto rosso: quello è la luce di un'alzata nulla.
    ctx.font = `600 ${26 * u}px system-ui, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillText('REC', largo - 24 * u, 44 * u);
  }
}

function linea(ctx, colore, spessa, tratti = []) {
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.setLineDash(tratti);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.lineWidth = spessa * 2;
  ctx.stroke();
  ctx.strokeStyle = colore;
  ctx.lineWidth = spessa;
  ctx.stroke();
  ctx.setLineDash([]);
}

function corpo(ctx, punti, k, u) {
  const visto = (lato) => lato.reduce((somma, i) => somma + punti[i].v, 0);
  const lato = visto(LATI[0]) >= visto(LATI[1]) ? LATI[0] : LATI[1];
  if (visto(lato) < 2) return;
  const [, anca, ginocchio] = lato.map((i) => punti[i]);
  // L'altezza del ginocchio: l'anca deve scendere sotto questa riga.
  if (Math.abs(anca.y - ginocchio.y) < Math.hypot(anca.x - ginocchio.x, anca.y - ginocchio.y) * 0.75) {
    ctx.beginPath();
    ctx.moveTo((Math.min(anca.x, ginocchio.x) - 40) * k, ginocchio.y * k);
    ctx.lineTo((Math.max(anca.x, ginocchio.x) + 40) * k, ginocchio.y * k);
    linea(ctx, anca.y > ginocchio.y ? '#ffffff' : LUCI.limite, 2.5 * u, [8 * u, 7 * u]);
  }
  ctx.beginPath();
  lato.forEach((i, n) => (n ? ctx.lineTo(punti[i].x * k, punti[i].y * k) : ctx.moveTo(punti[i].x * k, punti[i].y * k)));
  linea(ctx, 'rgba(255, 255, 255, 0.9)', 3 * u);
  for (const i of lato) {
    ctx.beginPath();
    ctx.arc(punti[i].x * k, punti[i].y * k, 7 * u, 0, 2 * Math.PI);
    ctx.fillStyle = SEGNO;
    ctx.fill();
    ctx.lineWidth = 2 * u;
    ctx.strokeStyle = '#ffffff';
    ctx.stroke();
  }
}

// Grandi: si leggono da tre metri, con il telefono a terra.
function numeri(ctx, serie, largo, u) {
  const ultima = serie.ripetizioni.at(-1), x = 28 * u;
  const scrivi = (testo, px, peso, dx, y, colore) => {
    ctx.font = `${peso} ${px * u}px system-ui, sans-serif`;
    ctx.lineWidth = px * u * 0.12;
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.lineJoin = 'round';
    ctx.strokeText(testo, dx, y);
    ctx.fillStyle = colore;
    ctx.fillText(testo, dx, y);
    return dx + ctx.measureText(testo).width;
  };
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  const dopo = scrivi(String(serie.ripetizioni.length), 170, 700, x, 158 * u, '#ffffff');
  if (!ultima) return;
  scrivi(`${ultima.media.toFixed(2).replace('.', ',')} m/s`, 52, 600, dopo + 136 * u, 116 * u, '#ffffff');
  // La luce si accende a giudizio finito: prima il busto può ancora raddrizzarsi, e non deve passare da rossa a verde.
  const attesa = serie.aperta === ultima;
  ctx.beginPath();
  ctx.arc(dopo + 74 * u, 98 * u, 44 * u, 0, 2 * Math.PI);
  ctx.fillStyle = attesa ? 'rgba(0, 0, 0, 0.35)' : LUCI[ultima.esito];
  ctx.fill();
  ctx.lineWidth = 6 * u;
  ctx.strokeStyle = attesa ? '#ffffff' : 'rgba(0, 0, 0, 0.6)';
  ctx.stroke();
  if (!ultima.motivi[0] || attesa) return;
  const [motivo] = ultima.motivi;
  ctx.font = `500 ${30 * u}px system-ui, sans-serif`;
  scrivi(motivo, 30 * Math.min(1, (largo - 2 * x) / ctx.measureText(motivo).width), 500, x, 206 * u, ultima.esito === 'buona' ? '#ffffff' : LUCI[ultima.esito]);
}
