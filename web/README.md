# Landing Builder

Editor web guidato per progettare landing page senza codice.

L'applicazione web attuale è in questa cartella (`web/`) ed è basata su Next.js. I file `../index.html` e `../studio.html` sono il prototipo statico precedente: servono come riferimento visivo e non importano, generano, salvano o esportano file.

## Avvio locale

```bash
cd web
npm install
npm run dev
```

Apri [http://127.0.0.1:3010](http://127.0.0.1:3010).

## Funzioni disponibili

- `/`: presentazione del prodotto.
- `/studio`: scelta dell'attività, gestione delle sezioni e dei contenuti, personalizzazione dello stile e anteprima desktop, tablet e telefono.
- Importazione locale di HTML/CSS/JavaScript e modalità codice avanzata; gli script importati restano modificabili ed esportabili, ma non vengono eseguiti nell'anteprima isolata.
- Esportazione locale dei file di progetto e download ZIP; nel browser i dati restano nella scheda corrente e non vengono salvati tra sessioni.

## Applicazione desktop

La versione desktop usa Tauri v2. L'apertura e il salvataggio dei progetti `.hstudio`, dei singoli file e degli ZIP usano i dialoghi nativi; l'accesso filesystem viene concesso solo ai file selezionati. L'importazione HTML/CSS/JavaScript e delle immagini resta esplicita tramite i selettori dell'interfaccia. Non sono previsti backend, autosalvataggio o caricamenti remoti.

```bash
npm run tauri:dev
npm run tauri:build
```

Il bundle Windows produce installer MSI e NSIS in `src-tauri/target/release/bundle/`. Le porte locali sono separate: web `3010`, Tauri `3011`, test E2E `3012`.

## Verifiche e produzione

```bash
npm run lint
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
npm run start
```

La suite browser avvia in automatico il server di sviluppo e verifica i canali installati di Chrome ed Edge e le build Playwright di Firefox e WebKit. WebKit non equivale a Safari reale; Safari e le versioni precedenti dei browser richiedono ambienti aggiuntivi.

GitHub Actions esegue lint, build e test browser sulle pull request; è disponibile anche l'avvio manuale. Il workflow `desktop-build.yml` crea i bundle per Windows, Linux e macOS sulle pull request o tramite avvio manuale.
