import { FilesetResolver, PoseLandmarker } from '../vendor/mediapipe/vision_bundle.mjs';
import { REGOLE, Serie } from './alzata.mjs';
import { Disco, Sfondo } from './disco.mjs';
import { trova } from './trova.mjs';
import { disegna } from './disegna.mjs';

const $ = (id) => document.getElementById(id);
const video = $('video'), tela = $('tela'), ctx = tela.getContext('2d', { alpha: false });
const piccola = document.createElement('canvas'), pctx = piccola.getContext('2d', { willReadFrequently: true });
const LATO = 640;                      // lato lungo dell'immagine su cui si fanno i conti
const LENTO = 45;                      // ms per fotogramma oltre i quali si passa al modello leggero
const ESITI = { buona: 'Valida', limite: 'Al limite', nulla: 'Nulla', senza: 'Non giudicata' };

let modello, nomeModello = 'full', costo = 0, visti = 0, orologio = 0, dalVivo = false, flusso, k = 1, pixel;
let disco, sfondo, serie, traccia = [], punti, riquadro, attivo = false, giro = 0, registratore, pezzi = [], filmato, suono, sveglio;

// --- Preparazione ---------------------------------------------------------------------------------------

const file = FilesetResolver.forVisionTasks('vendor/mediapipe');
async function carica(nome) {
  const crea = async (delegate) => PoseLandmarker.createFromOptions(await file, {
    baseOptions: { modelAssetPath: `vendor/mediapipe/pose_landmarker_${nome}.task`, delegate }, runningMode: 'VIDEO', numPoses: 1,
  });
  return crea('GPU').catch(() => crea('CPU'));
}
let pronto = carica(nomeModello);
pronto.catch(() => {});

function vai(stato) {
  document.body.dataset.stato = stato;
  document.body.toggleAttribute('data-vivo', dalVivo);
  $('avviso').textContent = { mira: 'Tocca il centro del disco più vicino, o la punta del bilanciere.', pronta: `Il cerchio segue il bordo del disco? ${dalVivo ? 'Premi, mettiti in posizione e parti.' : 'Allora inizia.'} Se no tocca di nuovo, o disegna un riquadro attorno al disco.` }[stato] ?? '';
}

async function apri(prepara) {
  $('errore').textContent = '';
  suono ??= new AudioContext();
  suono.resume();
  for (const b of document.querySelectorAll('#inizio button')) b.disabled = true;
  try {
    await prepara();
    modello = await pronto;
  } catch (e) {
    console.error(e);
    chiudi();
    $('errore').textContent = e.name === 'NotAllowedError' ? 'La fotocamera è bloccata: consentila per questa pagina.'
      : e.name === 'NotFoundError' ? 'Nessuna fotocamera trovata.'
      : navigator.mediaDevices ? `Non si apre: ${e.message || e}` : 'Il browser dà la fotocamera solo alle pagine https.';
    if (!modello) pronto = carica(nomeModello);
    return;
  } finally {
    for (const b of document.querySelectorAll('#inizio button')) b.disabled = false;
  }
  misuraTela();
  azzera();
  vai('mira');
  const mio = ++giro;
  segui(mio);
  if (!dalVivo) fotogramma(video.currentTime);
}

const conCamera = () => apri(async () => {
  dalVivo = true;
  if (!navigator.mediaDevices) throw new Error('niente https');
  flusso = await navigator.mediaDevices.getUserMedia({
    audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } },
  });
  video.srcObject = flusso;
  await video.play();
  sveglio = await navigator.wakeLock?.request('screen').catch(() => null);
});

const conVideo = (scelto) => apri(async () => {
  dalVivo = false;
  video.srcObject = null;
  video.src = URL.createObjectURL(scelto);
  await new Promise((bene, male) => {
    video.onerror = () => male(new Error('questo formato non si legge'));
    video.play().then(bene, male);     // iPhone non carica i fotogrammi finché il video non parte
  });
  video.pause();
  video.currentTime = 0;
  $('cursore').max = video.duration;
  $('cursore').value = 0;
});

function misuraTela() {
  const { videoWidth: w, videoHeight: h } = video, r = Math.min(1, LATO / Math.max(w, h));
  tela.width = w;
  tela.height = h;
  piccola.width = Math.round(w * r);
  piccola.height = Math.round(h * r);
  k = w / piccola.width;
}

function azzera() {
  disco = serie = punti = riquadro = undefined;
  sfondo = new Sfondo(piccola.width, piccola.height);
  traccia = [];
  attivo = false;
}

function chiudi() {
  giro++;
  ferma();
  flusso?.getTracks().forEach((t) => t.stop());
  flusso = undefined;
  sveglio?.release();
  video.pause();
  video.srcObject = null;
  if (video.src) { URL.revokeObjectURL(video.src); video.removeAttribute('src'); }
  vai('inizio');
}

// --- Un fotogramma alla volta ----------------------------------------------------------------------------

function segui(mio) {
  if (mio !== giro) return;
  video.requestVideoFrameCallback((ora, dati) => {
    if (mio !== giro) return;
    if (video.videoWidth !== tela.width || video.videoHeight !== tela.height) { ferma(); misuraTela(); azzera(); vai('mira'); }     // telefono girato: si ricomincia
    fotogramma(dalVivo ? (dati.captureTime ?? ora) / 1000 : dati.mediaTime * Number($('lento').value));
    segui(mio);
  });
}

// Media dei pixel di una zona. Conta il canale più acceso: così un disco rosso si stacca dal fondo nero.
function ritaglia(x, y, largo, alto, colonne, righe) {
  const { width: W, height: H } = piccola, uscita = new Float32Array(colonne * righe), px = largo / colonne, py = alto / righe;
  for (let r = 0; r < righe; r++) {
    for (let c = 0; c < colonne; c++) {
      let somma = 0;
      for (const a of [0.25, 0.75]) {
        for (const b of [0.25, 0.75]) {
          const X = Math.min(W - 1, Math.max(0, Math.floor(x + (c + a) * px))), Y = Math.min(H - 1, Math.max(0, Math.floor(y + (r + b) * py)));
          const i = 4 * (Y * W + X);
          somma += Math.max(pixel[i], pixel[i + 1], pixel[i + 2]);
        }
      }
      uscita[r * colonne + c] = somma / 4;
    }
  }
  return uscita;
}

function fotogramma(t) {
  const inizio = performance.now();
  pctx.drawImage(video, 0, 0, piccola.width, piccola.height);
  pixel = pctx.getImageData(0, 0, piccola.width, piccola.height).data;
  orologio = Math.max(orologio + 1, inizio);
  const trovati = modello.detectForVideo(video, orologio).landmarks[0];
  punti = trovati?.map((p) => ({ x: p.x * piccola.width, y: p.y * piccola.height, v: p.visibility ?? 1 }));
  const camera = sfondo.segui(ritaglia), dove = disco?.segui(ritaglia, t);
  if (disco) disco.perso = !dove;
  if (attivo && serie) {
    if (dove) traccia.push({ x: dove.x - camera.x, y: dove.y - camera.y });
    const fatta = serie.aggiungi(t, punti, dove, camera.y);
    if (serie.profonda) nota(880, 0.12);
    if (fatta && dalVivo) di(String(fatta.numero));
    if (dalVivo && serie.giudicata?.esito === 'nulla') di('Nulla');
    if (traccia.length > 90) traccia.shift();
  }
  dipingi();
  costo += (performance.now() - inizio - costo) * 0.1;
  adatta();
}

const dipingi = () => disegna(ctx, {
  largo: tela.width, alto: tela.height, video, k, punti, disco, riquadro, traccia, camera: sfondo, serie, registra: registratore?.state === 'recording',
});

// Telefono lento: modello più leggero. Video registrato: si rallenta la riproduzione, per non saltare fotogrammi.
function adatta() {
  if (++visti % 20) return;
  if (!dalVivo) { if (attivo) video.playbackRate = Math.min(1, Math.max(0.25, 25 / costo)); return; }
  if (costo > LENTO && nomeModello === 'full' && visti > 60 && !attivo) {
    nomeModello = 'lite';
    carica('lite').then((m) => { modello.close(); modello = m; });
  }
}

// --- Il disco: un tocco, o un riquadro con il dito ----------------------------------------------------------

function punto(e) {
  const r = tela.getBoundingClientRect(), s = Math.min(r.width / tela.width, r.height / tela.height);
  return { x: (e.clientX - r.left - (r.width - tela.width * s) / 2) / s / k, y: (e.clientY - r.top - (r.height - tela.height * s) / 2) / s / k };
}
const TREMITO = 14;                    // pixel: un dito che si sposta meno di così ha solo toccato
let angolo;
tela.addEventListener('pointerdown', (e) => {
  if (!['mira', 'pronta'].includes(document.body.dataset.stato)) return;
  tela.setPointerCapture(e.pointerId);
  angolo = punto(e);
  disco = undefined;
  riquadro = undefined;
});
tela.addEventListener('pointermove', (e) => {
  if (!angolo) return;
  const p = punto(e);
  riquadro = { x: (angolo.x + p.x) / 2, y: (angolo.y + p.y) / 2, largo: Math.abs(p.x - angolo.x), alto: Math.abs(p.y - angolo.y) };
  if (!dalVivo) dipingi();
});
for (const fine of ['pointerup', 'pointercancel']) {
  tela.addEventListener(fine, () => {
    if (!angolo) return;
    const dove = angolo;
    angolo = undefined;
    const r = riquadro, tocco = !r || Math.max(r.largo, r.alto) < TREMITO;
    riquadro = undefined;
    if (!tocco) { if (r.alto > 16 && r.largo > 6) aggancia(r); else vai('mira'); return; }
    if (fine === 'pointercancel') return vai('mira');
    // La ricerca dura una frazione di secondo e ferma la pagina: prima si lascia comparire la scritta.
    const mio = giro, immagine = { pixel, largo: piccola.width, alto: piccola.height };
    $('avviso').textContent = 'Cerco il bordo del disco…';
    setTimeout(() => {
      if (mio !== giro || angolo || attivo) return;
      const trovato = trova(immagine, dove.x, dove.y);
      if (trovato) return aggancia(trovato);
      vai('mira');
      $('avviso').textContent = 'Qui non distinguo il bordo del disco. Tocca di nuovo, o disegna un riquadro attorno al disco.';
    }, 50);
  });
}

function aggancia(r) {
  disco = Object.assign(new Disco(r), { largo: r.largo, alto: r.alto });
  vai('pronta');
  if (!dalVivo) { disco.segui(ritaglia, video.currentTime * Number($('lento').value)); dipingi(); }
}

// --- La serie ----------------------------------------------------------------------------------------------

function parti() {
  const metri = (id, solito) => Number($(id).value) / 100 || solito;
  serie = new Serie({
    disco: disco?.alto ?? null, statura: metri('statura', 1.75), tipo: $('tipo').value || null,
    regole: { ...REGOLE, disco: metri('diametro', REGOLE.disco) },
  });
  traccia = [];
  filmato = undefined;
  attivo = true;
  vai('serie');
  if (dalVivo) {
    di('Via');                         // iPhone lascia parlare la pagina solo dopo una frase detta durante un tocco
    registra();
  }
  else { video.playbackRate = 0.5; video.play(); }
}

function registra() {
  if (!window.MediaRecorder || !tela.captureStream) return;
  const tipo = ['video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find((x) => MediaRecorder.isTypeSupported(x));
  pezzi = [];
  registratore = new MediaRecorder(tela.captureStream(30), { mimeType: tipo, videoBitsPerSecond: 8e6 });
  registratore.ondataavailable = (e) => { if (e.data.size) pezzi.push(e.data); };
  registratore.onstop = () => {
    const puro = registratore.mimeType.split(';')[0], ora = new Date();
    const nome = `alzata-${ora.toLocaleDateString('sv')}-${ora.toTimeString().slice(0, 5).replace(':', '')}.${puro === 'video/mp4' ? 'mp4' : 'webm'}`;
    filmato = new File(pezzi, nome, { type: puro });
    $('salva').hidden = false;
  };
  registratore.start(1000);            // a pezzi: se qualcosa va storto non si perde tutto
}

function ferma() {
  if (registratore?.state === 'recording') registratore.stop();
  attivo = false;
}

function finisci() {
  if (!attivo) return;
  serie.chiudi();
  dipingi();
  ferma();
  video.pause();
  risultati();
  vai('fine');
}

const it = (numero, cifre = 2) => (Number.isFinite(numero) ? numero.toFixed(cifre).replace('.', ',') : '–');

function risultati() {
  $('salva').hidden = true;
  const r = serie.ripetizioni, tipo = r.length && r.every((x) => x.tipo === r[0].tipo) ? (r[0].tipo === 'squat' ? 'Squat' : 'Stacco') : 'Serie';
  const valide = r.filter((x) => x.esito === 'buona').length, giudicate = r.some((x) => x.esito !== 'senza');
  $('titolo').textContent = r.length ? `${tipo}: ${r.length} ${r.length === 1 ? 'ripetizione' : 'ripetizioni'}${giudicate ? `, ${valide} ${valide === 1 ? 'valida' : 'valide'}` : ''}` : 'Nessuna ripetizione riconosciuta';
  $('stima').textContent = !r.length ? 'Controlla che il riquadro fosse proprio sul disco e che il bilanciere restasse nell’inquadratura.' : !serie.conDisco ? 'Senza disco il conteggio e le velocità sono approssimativi: niente luci e niente RPE.'
    : serie.ritmo < 12 ? `Solo ${Math.round(serie.ritmo)} fotogrammi al secondo: le velocità sono approssimative, quindi niente RPE.` : '';
  const sforzo = serie.sforzo;
  $('sforzo').hidden = !sforzo;
  if (sforzo) {
    $('rpe').textContent = `RPE ${it(sforzo.valore, sforzo.valore % 1 ? 1 : 0)}${sforzo.oMeno ? ' o meno' : ''}`;
    $('daDove').textContent = `Stima dalla ripetizione più lenta, ${it(sforzo.lenta)} m/s. ${sforzo.daSquat ? 'In media sbaglia di un punto.' : 'La curva viene dallo squat: nello stacco può sbagliare di 2 punti o più.'}`;
  }
  $('righe').replaceChildren(...r.map((x) => {
    const riga = document.createElement('tr');
    for (const testo of [x.numero, '', it(x.media), it(x.picco), Math.round(x.corsa * 100), x.calo > 0.005 ? `−${Math.round(x.calo * 100)}%` : '']) riga.append(Object.assign(document.createElement('td'), { textContent: testo }));
    const luce = Object.assign(document.createElement('span'), { className: `luce ${x.esito}` });
    const perche = Object.assign(document.createElement('small'), { textContent: x.motivi.join('; ') });
    riga.children[1].append(luce, ESITI[x.esito], perche);
    return riga;
  }));
  $('tabella').hidden = $('regole').hidden = !r.length;
}

async function salva() {
  if (navigator.canShare?.({ files: [filmato] })) {
    try { await navigator.share({ files: [filmato] }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(filmato), download: filmato.name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

async function ancora() {
  azzera();
  if (dalVivo) { await video.play(); sveglio = await navigator.wakeLock?.request('screen').catch(() => null); }
  else { video.currentTime = 0.001; $('cursore').value = 0; }
  vai('mira');
}

// --- Voce e suoni ------------------------------------------------------------------------------------------

function nota(hz, secondi) {
  if (!$('voce').checked) return;
  const o = new OscillatorNode(suono, { frequency: hz }), g = new GainNode(suono, { gain: 0.35 }), ora = suono.currentTime;
  g.gain.setTargetAtTime(0, ora + secondi, 0.03);
  o.connect(g).connect(suono.destination);
  o.start();
  o.stop(ora + secondi + 0.2);
}

function di(frase) {
  if (!$('voce').checked || !window.speechSynthesis) return;
  speechSynthesis.cancel();
  speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(frase), { lang: 'it-IT', rate: 1.15 }));
}

// --- Comandi -----------------------------------------------------------------------------------------------

$('camera').addEventListener('click', conCamera);
$('scegli').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', () => { if ($('file').files[0]) conVideo($('file').files[0]); $('file').value = ''; });
for (const id of ['parti', 'senza']) $(id).addEventListener('click', parti);
$('ferma').addEventListener('click', finisci);
$('salva').addEventListener('click', salva);
$('ancora').addEventListener('click', ancora);
for (const b of document.querySelectorAll('.esci')) b.addEventListener('click', chiudi);
$('cursore').addEventListener('input', () => { disco = undefined; video.currentTime = Number($('cursore').value); vai('mira'); });
video.addEventListener('ended', finisci);
addEventListener('dragover', (e) => e.preventDefault());
addEventListener('drop', (e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && document.body.dataset.stato === 'inizio') conVideo(f); });
for (const id of ['statura', 'diametro', 'tipo', 'voce']) {
  const campo = $(id), quale = campo.type === 'checkbox' ? 'checked' : 'value', salvato = localStorage.getItem(id);
  if (salvato !== null) campo[quale] = quale === 'checked' ? salvato === 'true' : salvato;
  campo.addEventListener('change', () => localStorage.setItem(id, campo[quale]));
}
document.addEventListener('visibilitychange', () => { if (document.hidden && dalVivo && attivo) finisci(); });
if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js');
