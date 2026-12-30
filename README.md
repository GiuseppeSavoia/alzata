# Alzata

Squat e stacco dal telefono: conta le ripetizioni, stima se sono valide e misura la velocità del bilanciere, dal vivo. Alla fine
salva il video con sopra punti, traccia e numeri.

## Come si usa
1. Telefono fermo, **di lato**, all'altezza del ginocchio. Nell'inquadratura: tutto il corpo e il disco.
2. «Usa la fotocamera», poi con il dito un riquadro attorno al disco più vicino. Il disco dà anche la scala: se non è da 45 cm, il diametro va scritto
   nella prima schermata.
3. «Inizia». Il numero si legge da lontano, la voce conta, e nello squat un suono avvisa quando l'anca passa sotto il ginocchio.
4. «Ferma»: tabella della serie e «Salva il video».

Si può anche aprire un video già girato. Sul Mac: `./alzata`. Per i video al rallentatore va scelta la voce giusta, se no le velocità sono sbagliate.

| Luce | Significa |
|---|---|
| bianca | buona |
| gialla | al limite: decide l'occhio |
| rossa | nulla: alta, bilanciere che ridiscende, ginocchia o busto non distesi |
| grigia | non giudicata: la ripresa non è di lato, o il corpo non si vede |

## Come funziona
- **Si conta il bilanciere, non il corpo.** Chi si china e si rialza senza alzare il peso, visto dai soli punti del corpo, sembra fare
  uno stacco: su un minuto e mezzo di prova il conteggio dal corpo dava 20 ripetizioni invece di 5.
- **Disco** (`src/disco.mjs`): si cerca in ogni fotogramma il punto che somiglia di più al disco indicato, seguendone anche la rotazione.
  Se non somiglia più a quello di partenza lo dichiara perso, invece di seguire altro. Sei riquadri di sfondo misurano se si muove la camera.
- **Ripetizioni** (`src/alzata.mjs`): una salita di almeno 25 cm. La velocità viene dalla parabola che passa meglio tra i punti
  di un quarto di secondo; quella media va da quando il bilanciere si stacca a quando si ferma.
- **Corpo**: 33 punti da MediaPipe. Tutte le soglie sono in cima a `src/alzata.mjs`.

## Quanto fidarsi
- **Conteggio**: 14 ripetizioni su 14, nessuna inventata, su 5 spezzoni presi da 3 video (uno squat, uno stacco e stacchi pesanti con camera a
  mano). Le soglie però sono state messe a punto guardando proprio quelli: la prova vera sono riprese nuove, dal telefono.
- **Velocità**: verificata su un disco finto dal percorso noto, non contro un encoder vero. Regge fino a 12 fotogrammi al secondo; a 8
  l'errore arriva al 20%, e l'app lo segnala.
- **Chiusura**: su gambe dritte il ginocchio misura da 153° a 180°, quindi si segnalano solo ginocchia e busto chiaramente piegati.
- **Alzate nulle**: provate solo su figure finte, mai su un'alzata sbagliata vera.
- **Profondità**: verificata solo su figure finte. MediaPipe segna il centro delle articolazioni, mentre il regolamento guarda la piega
  dell'anca e la cima del ginocchio: qualche centimetro di incertezza c'è sempre.
- Senza riquadro sul disco è tutto approssimativo.

## Riservatezza
Il video resta sul telefono. La pagina non può collegarsi ad altri siti: è vietato in `index.html`, anche a MediaPipe, che altrimenti
manderebbe statistiche d'uso a Google.

## Prove
`node --test`. Dopo ogni modifica cambiare il numero di versione in `sw.js`, o i telefoni tengono i file vecchi.
