# Roadmap: Funzioni avanzate del workspace

## Obiettivo

Estendere il workspace visuale con cronologia, modifica delle proprietà, gestione delle risorse e strumenti di qualità, mantenendo elaborazione locale e anteprima sicura. Le fasi sono separate dal PR #8 e dalle sue modifiche.

## Decisioni approvate

- Il progetto dell'editor si salva e si riapre esplicitamente come `.hstudio`: un archivio ZIP con manifest JSON e risorse, distinto dallo ZIP statico del sito.
- Immagini supportate: PNG, JPEG, WebP e GIF; SVG solo dopo sanitizzazione.
- Limiti: 20 MB per risorsa e 100 MB per progetto. Il criterio compresso/decompresso è da definire nella fase del formato.
- Nessun autosalvataggio nel browser, cloud o backend; i file restano locali.
- L'anteprima non carica risorse esterne e continua a trattare i file importati come non attendibili.

## Fasi

### 1. Cronologia e scorciatoie

Issue [#9 — Cronologia Annulla/Ripristina](https://github.com/AR-ITdev/htmlStudio/issues/9).

Tracciare fino a 50 modifiche a contenuti, attività, sezioni, palette e spaziatura; azzerare la cronologia visuale quando un'importazione riesce; aggiungere undo/redo accessibile e scorciatoie che non interferiscano con input, contenteditable e modalità codice. Implementata sul branch `issue-9`, in attesa di PR.

### 2. Formato progetto locale

Issue [#10 — Formato `.hstudio`](https://github.com/AR-ITdev/htmlStudio/issues/10).

Definire manifest versionato, regole di compatibilità e validazione del pacchetto. Il salvataggio e l'apertura sono operazioni esplicite; l'importazione di un progetto non deve sostituire lo stato corrente in caso di errore.

### 3. Controlli visuali contestuali

Issue [#11 — Controlli visuali per link e sezioni](https://github.com/AR-ITdev/htmlStudio/issues/11).

Modificare dal canvas destinazioni dei link, sfondi e spaziatura; mantenere testo e nome accessibile modificabili direttamente. Le immagini saranno collegate tramite la libreria asset della fase 4.

### 4. Libreria di immagini e risorse

Issue [#12 — Immagini e risorse locali](https://github.com/AR-ITdev/htmlStudio/issues/12). Dipende dal formato #10 e si integra con i controlli visuali #11.

Importare, sostituire e riutilizzare risorse locali; conservare file e riferimenti nel `.hstudio` e includerli nell'export statico. Validare formati, collisioni e dimensioni; sanitizzare SVG prima dell'uso.

### 5. Sezioni e template riutilizzabili

Issue [#13 — Libreria di sezioni e template](https://github.com/AR-ITdev/htmlStudio/issues/13). I template personalizzati richiedono il formato #10.

Offrire preset di sezioni e pagina, ricerca e anteprima; consentire il riuso dei template personalizzati nel progetto locale. I preset non devono sostituire contenuti con dati dimostrativi inventati.

### 6. Verifiche prima dell'export

Issue [#14 — Verifiche SEO e accessibilità](https://github.com/AR-ITdev/htmlStudio/issues/14). La verifica completa di link e immagini richiede le fasi #11 e #12.

Mostrare avvisi azionabili su metadata, gerarchia dei titoli, link, testi alternativi, contrasto e risorse mancanti. Gli avvisi non bloccano l'export e l'analisi resta locale.

## Sequenza consigliata

1. Completare #9.
2. Definire e implementare #10.
3. Implementare #11 e #12 nell'ordine concordato, rispettando le dipendenze.
4. Proseguire con #13 e completare #14 quando i controlli sugli asset sono disponibili.

Le issue #11 e #13 possono essere rivalutate come lavoro parallelo se le rispettive dipendenze non cambiano.

## Decisioni tecniche da chiudere

- Struttura e versionamento del manifest `.hstudio`, gestione delle versioni future e dei file corrotti.
- Applicazione dei limiti ai byte compressi, ai dati estratti o a entrambi.
- Politica e test di sanitizzazione SVG, inclusi script, handler e riferimenti esterni.
- Comportamento undo/redo quando si apre un progetto diverso o si modifica il codice importato.
- Modalità di creazione, aggiornamento e riuso dei template personalizzati.

## Stato

Roadmap approvata dall'utente il 2026-12-01; prima fase: issue #9.
