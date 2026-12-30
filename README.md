# Alzata

Squat e stacco dal telefono: conta le ripetizioni, stima se sono valide da gara e misura la velocità del bilanciere, dal vivo. Alla fine
stima l'RPE della serie e salva il video con sopra punti, traccia e numeri.

## Come si usa
1. Telefono fermo, **di lato**, all'altezza del ginocchio. Nell'inquadratura: tutto il corpo e il disco.
2. «Usa la fotocamera», poi un tocco sul centro del disco più vicino, o sulla punta del bilanciere: il bordo del disco lo trova da sola. Se il
   cerchio non combacia si tocca di nuovo, o si disegna un riquadro attorno al disco. Il disco dà anche la scala: se non è da 45 cm, il
   diametro va scritto nella prima schermata.
3. «Inizia». Il numero si legge da lontano, la voce conta, e nello squat un suono avvisa quando l'anca passa sotto il ginocchio.
4. «Ferma»: tabella della serie e «Salva il video».

Si può anche aprire un video già girato. Sul Mac: `./alzata`. Per i video al rallentatore va scelta la voce giusta, se no le velocità sono sbagliate.

| Luce | Significa |
|---|---|
| verde | valida (in gara è bianca) |
| gialla | al limite: decide l'occhio |
| rossa | nulla, per una delle cause qui sotto |
| grigia | non giudicata: la ripresa non è di lato, o il corpo non si vede |

La luce si accende a giudizio finito, entro un secondo dalla chiusura; prima si vede solo un cerchio vuoto.

## Che cosa controlla
[Regolamento tecnico IPF](https://www.powerlifting.sport/rules/codes/info/technical-rules) in vigore dal 1° marzo 2026, punti 4.1.1 e 4.3.1.

| Causa di nullo | Squat | Stacco |
|---|---|---|
| Anca non sotto la cima del ginocchio | sì, solo di lato | – |
| Doppio rimbalzo in buca | sì, da 3 cm | – |
| Bilanciere che ridiscende durante la salita | sì, da 2 cm | sì, da 2 cm; l'assestamento finale è ammesso |
| Ginocchia non distese | in partenza e in chiusura | in chiusura |
| Busto non eretto | – | sì |
| Spalle non dietro il bilanciere (precisato nel 2026) | – | solo come dubbio, luce gialla |
| Comandi dell'arbitro, piedi che si spostano, gomiti sulle gambe, aiuto degli assistenti, bilanciere appoggiato alle cosce o lasciato cadere | no | no |

## Come funziona
- **Si conta il bilanciere, non il corpo.** Chi si china e si rialza senza alzare il peso, visto dai soli punti del corpo, sembra fare
  uno stacco: su un minuto e mezzo di prova il conteggio dal corpo dava 20 ripetizioni invece di 5.
- **Disco** (`src/disco.mjs`): si cerca in ogni fotogramma il punto che somiglia di più al disco indicato, seguendone anche la rotazione.
  Se non somiglia più a quello di partenza lo dichiara perso, invece di seguire altro. Sei riquadri di sfondo misurano se si muove la camera.
- **Tocco** (`src/trova.mjs`): attorno al punto toccato si prova un'ellisse di ogni misura e forma, e si tiene la più grande che ha il colore uguale
  subito dentro il bordo e diverso subito fuori.
- **Ripetizioni** (`src/alzata.mjs`): una salita di almeno 25 cm. La velocità viene dalla parabola che passa meglio tra i punti
  di un quarto di secondo; quella media va da quando il bilanciere si stacca a quando si ferma.
- **RPE**: dalla velocità media della ripetizione più lenta, con una retta ricavata dai [dati aperti](https://osf.io/5ejcp) di Jukic e altri
  (2024): 276 serie di squat a cedimento di 46 persone. A 0,23 m/s dà 9,5; dalle quattro ripetizioni di margine in su dice solo «6 o meno».
- **Corpo**: 33 punti da MediaPipe. Tutte le soglie sono in cima a `src/alzata.mjs`.

## Quanto fidarsi
- **Conteggio**: 14 ripetizioni su 14, nessuna inventata, su 5 spezzoni presi da 3 video (uno squat, uno stacco e stacchi pesanti con camera a
  mano). Le soglie però sono state messe a punto guardando proprio quelli: la prova vera sono riprese nuove, dal telefono.
- **Velocità**: verificata su un disco finto dal percorso noto, non contro un encoder vero. Regge fino a 12 fotogrammi al secondo; a 8
  l'errore arriva al 20%, e l'app lo segnala.
- **Tocco**: sui cinque spezzoni usati per metterlo a punto, l'altezza del disco è giusta entro il 10% in 144 tocchi su 153, ed entro il 5% in 91.
  Quando sbaglia lo vede di solito un po' piccolo, e allora la velocità risulta un po' alta e l'RPE un po' basso. Un disco nero su una parete nera
  spesso non lo trova, e lo dice.
- **RPE**: sullo squat, provato ogni volta su una persona lasciata fuori, sbaglia in media di 1,1 punti; entro 2 nell'84% dei casi. Il numero di
  ripetizioni e il calo di velocità non lo migliorano. Per lo stacco non ci sono dati aperti: usa la curva dello squat, quindi è solo indicativo.
- **Chiusura**: su gambe dritte il ginocchio misura da 153° a 180°, quindi si segnalano solo ginocchia e busto chiaramente piegati.
- **Alzate nulle**: provate solo su figure finte, mai su un'alzata sbagliata vera.
- **Profondità**: verificata solo su figure finte. MediaPipe segna il centro delle articolazioni, mentre il regolamento guarda la piega
  dell'anca e la cima del ginocchio: qualche centimetro di incertezza c'è sempre. Di tre quarti non si giudica: su uno squat vero, al
  parallelo, la prospettiva dava «12 cm sotto».
- Senza disco il conteggio e le velocità sono approssimativi, e non ci sono né luci né RPE.

## Riservatezza
Il video resta sul telefono. La pagina non può collegarsi ad altri siti: è vietato in `index.html`, anche a MediaPipe, che altrimenti
manderebbe statistiche d'uso a Google.

## Prove
`node --test`. Dopo ogni modifica cambiare il numero di versione in `sw.js`, o i telefoni tengono i file vecchi.
