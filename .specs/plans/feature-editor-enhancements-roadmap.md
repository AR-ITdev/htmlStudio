# Roadmap: Funzioni avanzate del workspace

## Obiettivo

Estendere il workspace visuale con cronologia, modifica delle proprietà, gestione delle risorse e strumenti di qualità, mantenendo elaborazione locale e anteprima sicura. Le fasi sono separate dal PR #8 e dalle sue modifiche.

Le integrazioni proposte per il secondo passo, i criteri di verifica e le decisioni ancora da confermare sono raccolti in [editor-second-step.md](../specs/editor-second-step.md). Il documento non anticipa l'implementazione né modifica le decisioni approvate sotto.

## Decisioni approvate

- Il progetto dell'editor si salva e si riapre esplicitamente come `.hstudio`: un archivio ZIP con manifest JSON e risorse, distinto dallo ZIP statico del sito.
- Immagini supportate: PNG, JPEG, WebP e GIF; SVG solo dopo sanitizzazione con DOMPurify.
- Limiti `.hstudio`: 20 MiB per file compresso e estratto, 100 MiB per archivio e totale estratto, 1 MiB per manifest e 10.000 voci per archivio; massimo 200 immagini per progetto.
- Preview e salvataggio restano locali; l'apertura non carica risorse esterne.
- Nessun autosalvataggio nel browser, cloud o backend; i file restano locali.
- L'anteprima non carica risorse esterne e continua a trattare i file importati come non attendibili.

## Fasi

### 0. Fedeltà dell'anteprima e dell'export

Issue [#17 — Fedeltà anteprima/export e viewport responsive](https://github.com/AR-ITdev/htmlStudio/issues/17).

Garantire che il sito esportato riproduca il canvas alle diverse larghezze e sia utilizzabile su telefono. Introdurre regole di rendering condivise, test sui file effettivamente esportati e avvisi sui contenuti non compilati. Implementazione completata: meta viewport per l'HTML visuale, regole di rendering allineate dove possibile, anteprima adattata alla larghezza disponibile, avvisi sui contenuti provvisori e test di fedeltà sui file esportati a più larghezze, temi e layout.

### 1. Cronologia e scorciatoie

Issue [#9 — Cronologia Annulla/Ripristina](https://github.com/AR-ITdev/htmlStudio/issues/9).

Tracciare fino a 50 modifiche a contenuti, attività, sezioni, palette e spaziatura; azzerare la cronologia visuale quando un'importazione riesce; aggiungere undo/redo accessibile e scorciatoie che non interferiscano con input, contenteditable e modalità codice. Implementata nel PR [#15](https://github.com/AR-ITdev/htmlStudio/pull/15).

### 2. Formato progetto locale

Issue [#10 — Formato `.hstudio`](https://github.com/AR-ITdev/htmlStudio/issues/10).

Implementata inizialmente nella versione 1; il formato corrente è v11, con migrazioni compatibili, validazione di percorsi, contenuti e risorse binarie, limiti compressi/decompressi e rifiuto degli archivi non validi senza sostituire il progetto corrente. La v8 persiste i blocchi, la v9 aggiunge sfondi e collegamenti contestuali, la v10 aggiunge immagini locali, la v11 template personali e descrizione SEO. Specifica e verifiche sono in `.specs/specs/editor-project-format.md`.

### 3. Livelli responsive e modifica singola e bulk

Issue [#16 — Livelli responsive e modifica singola e bulk](https://github.com/AR-ITdev/htmlStudio/issues/16).

Introdurre un modello gerarchico di elementi e un pannello livelli sincronizzato con la selezione sul canvas. Consentire inserimento, duplicazione, eliminazione, riordino e raggruppamento degli elementi; prevedere blocco e visibilità dei livelli, indicatori di trascinamento e alternative da tastiera. La modifica può interessare un elemento o una selezione multipla; le modifiche bulk si applicano solo a proprietà visuali condivisibili e mostrano esplicitamente i valori misti. Il layout resta responsive, non basato su coordinate assolute. Dipende da #9 e dal modello condiviso con #10 e fornisce la selezione per #11.

Prevedere layout automatici a righe e colonne, regolazioni e indicazioni per il dispositivo corrente, eredità dei valori con possibilità di ripristino, anteprima a larghezza regolabile e avvisi per contenuti tagliati o controlli troppo piccoli. Le regole esatte di breakpoint, ereditarietà e operazioni consentite sono da progettare prima dell'implementazione.

Implementazione completata: selezione multipla tra sezioni ed elementi, controlli bulk limitati alle proprietà condivise (colore e dimensione del testo per livelli compatibili; allineamento e spaziatura per sole sezioni), valori misti espliciti, visibilità, blocco ereditato ai discendenti, riordino accessibile, larghezza dell'anteprima regolabile, undo/redo ed export. Il formato `.hstudio` conserva lo stato e migra le versioni precedenti.

### 4. Controlli visuali contestuali

Issue [#11 — Controlli visuali per link e sezioni](https://github.com/AR-ITdev/htmlStudio/issues/11).

Modificare dal canvas destinazioni dei link, sfondi e spaziatura usando la selezione e i livelli della fase 3; mantenere testo e nome accessibile modificabili direttamente. Le immagini saranno collegate tramite la libreria asset della fase 5. Dipende da #10 e #16.

Implementazione completata: controlli contestuali per URL sicuri e comportamento dei pulsanti, sfondi di sezione basati sui ruoli della palette e spaziatura responsive. Il formato `.hstudio` v9 persiste sfondi e collegamenti e migra le versioni precedenti.

### 5. Libreria di immagini e risorse

Issue [#12 — Immagini e risorse locali](https://github.com/AR-ITdev/htmlStudio/issues/12). Dipende dal formato #10 e si integra con i controlli visuali #11.

Importare, sostituire e riutilizzare risorse locali; conservare file e riferimenti nel `.hstudio` e includerli nell'export statico. Validare formati, collisioni e dimensioni; sanitizzare SVG prima dell'uso.

Piano dettagliato in [feature-immagini-risorse-locali.md](./feature-immagini-risorse-locali.md).

Implementazione completata nel formato `.hstudio` v10: gestione locale della libreria, assegnazioni accessibili per sezione, drop di immagini, preview/export e sanitizzazione SVG. TypeScript, lint, build e suite E2E cross-browser sono verdi.

### 6. Sezioni e template riutilizzabili

Issue [#13 — Libreria di sezioni e template](https://github.com/AR-ITdev/htmlStudio/issues/13). I template personalizzati richiedono il formato #10.

Offrire preset di sezioni e pagina, ricerca e anteprima; consentire il riuso dei template personalizzati nel progetto locale. I preset non devono sostituire contenuti con dati dimostrativi inventati.

Implementata nella branch `issue-13-14-stack`: preset con ricerca e anteprima, template personali di pagina o sezioni selezionate salvati in `.hstudio` v11, con migrazione v1–v10 e applicazione compatibile con Annulla/Ripristina. I template conservano stili, ordine, link e immagini referenziate. I componenti restano modificabili singolarmente; l'avvio guidato è facoltativo.

### 7. Verifiche prima dell'export

Issue [#14 — Verifiche SEO e accessibilità](https://github.com/AR-ITdev/htmlStudio/issues/14). La verifica completa di link e immagini richiede le fasi #11 e #12.

Mostrare avvisi azionabili su metadata, gerarchia dei titoli, link, testi alternativi, contrasto e risorse mancanti. Gli avvisi non bloccano l'export e l'analisi resta locale.

Implementata nella branch `issue-13-14-stack`: pannello di verifica SEO/accessibilità, navigazione ai controlli, descrizione persistita in `.hstudio` v11 e analisi non bloccante anche per immagini senza alt. Il titolo hero è un H1 nell'anteprima e nell'export; WCAG 2.2 AA per il contrasto.

## Sequenza consigliata

1. Completati #9 e #10.
2. Completato #16 con il modello a livelli e la selezione multipla.
3. Completate #11 e #12 nell'ordine concordato.
4. Completata la fedeltà anteprima/export #17; integrare e verificare #13 e #14 senza regressioni.

Le issue #11 e #13 possono essere rivalutate come lavoro parallelo dopo #10 e #16 se le rispettive dipendenze non cambiano.

## Decisioni tecniche da chiudere

- Misurare il picco di memoria su un progetto `.hstudio` da circa 99,5 MiB: benchmark manuale Windows/Chrome completato; picchi aggregati di Chrome e discendenti 1.472 MiB working set / 1.253 MiB private (baseline) e 1.462 / 1.194 MiB (ottimizzazione). Sono stime specifiche della macchina, non soglie CI; dettagli e limiti del fixture in `feature-immagini-risorse-locali.md`.
- Eventuali moduli di contatto con invio effettivo richiedono un servizio separato e una decisione esplicita: lo ZIP statico da solo non invia messaggi.

## Stato

Roadmap approvata dall'utente il 2026-12-01; #9 implementata nel PR #15; #10, #11, #12 e #16 completate localmente; #17 in PR #28. #13 e #14 sono implementate nella branch `issue-13-14-stack`, basata su `issue-17-stack`; lint, build, TypeScript ed E2E cross-browser (222 passati, 6 skip previsti) sono verdi. Le modifiche non sono state integrate in `main`. Limiti, massimo di 200 immagini e uso di DOMPurify per #12 approvati il 2026-12-01.
