# Landing Builder

Editor web guidato per progettare landing page senza codice.

L'applicazione web attuale è in questa cartella (`web/`) ed è basata su Next.js. I file `../index.html` e `../studio.html` sono il prototipo statico precedente: servono come riferimento visivo e non importano, generano, salvano o esportano file.

## Avvio locale

```bash
cd web
npm install
npm run dev
```

Apri [http://localhost:3000](http://localhost:3000).

## Funzioni disponibili

- `/`: presentazione del prodotto.
- `/studio`: scelta dell'attività, gestione delle sezioni e dei contenuti, personalizzazione dello stile e anteprima desktop, tablet e telefono.
- Importazione locale di HTML/CSS/JavaScript e modalità codice avanzata; gli script importati restano modificabili ed esportabili, ma non vengono eseguiti nell'anteprima isolata.
- Esportazione locale dei file di progetto e download ZIP; i dati restano nella scheda corrente del browser e non vengono salvati tra sessioni.

## Verifiche e produzione

```bash
npm run lint
npm run build
npx playwright install chromium firefox webkit
npm run test:e2e
npm run start
```

La suite browser avvia in automatico il server di sviluppo e verifica i canali installati di Chrome ed Edge e le build Playwright di Firefox e WebKit. WebKit non equivale a Safari reale; Safari e le versioni precedenti dei browser richiedono ambienti aggiuntivi.

GitHub Actions esegue lint, build e test browser sulle pull request; è disponibile anche l'avvio manuale.
