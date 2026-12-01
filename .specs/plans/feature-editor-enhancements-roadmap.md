# Roadmap: Funzioni avanzate del workspace

## Obiettivo

Estendere il workspace visuale con cronologia, modifica delle proprietà, gestione delle risorse e strumenti di qualità, mantenendo elaborazione locale e anteprima sicura. Le fasi sono separate dal PR #8 e dalle sue modifiche.

## Decisioni approvate

- Il progetto dell'editor si salva e si riapre esplicitamente come `.hstudio`: un archivio ZIP con manifest JSON e risorse, distinto dallo ZIP statico del sito.
- Immagini supportate: PNG, JPEG, WebP e GIF; SVG solo dopo sanitizzazione con DOMPurify.
- Limiti: 20 MB per risorsa non compressa, 150 MB totali non compressi e 150 MB per l'archivio compresso; massimo 200 immagini per progetto.
- Prestazioni: l'apertura può richiedere circa 300 MB per archivio compresso e dati estratti, oltre al browser e alla preview; i limiti e i test devono preservare l'elaborazione locale.
- Nessun autosalvataggio nel browser, cloud o backend; i file restano locali.
- L'anteprima non carica risorse esterne e continua a trattare i file importati come non attendibili.

## Fasi

### 1. Cronologia e scorciatoie

Issue [#9 — Cronologia Annulla/Ripristina](https://github.com/AR-ITdev/htmlStudio/issues/9).

Tracciare fino a 50 modifiche a contenuti, attività, sezioni, palette e spaziatura; azzerare la cronologia visuale quando un'importazione riesce; aggiungere undo/redo accessibile e scorciatoie che non interferiscano con input, contenteditable e modalità codice. Implementata nel PR [#15](https://github.com/AR-ITdev/htmlStudio/pull/15).

### 2. Formato progetto locale

Issue [#10 — Formato `.hstudio`](https://github.com/AR-ITdev/htmlStudio/issues/10).

Definire manifest versionato, regole di compatibilità e validazione del pacchetto. Il salvataggio e l'apertura sono operazioni esplicite; l'importazione di un progetto non deve sostituire lo stato corrente in caso di errore.

### 3. Livelli responsive e modifica singola e bulk

Issue [#16 — Livelli responsive e modifica singola e bulk](https://github.com/AR-ITdev/htmlStudio/issues/16).

Introdurre un modello gerarchico di elementi e un pannello livelli sincronizzato con la selezione sul canvas. Consentire modifica singola e multi-selezione; le modifiche bulk si applicano solo a proprietà visuali condivisibili e mostrano esplicitamente i valori misti. Il layout resta responsive, non basato su coordinate assolute. Dipende da #9 e #10 e fornisce la selezione per #11.

### 4. Controlli visuali contestuali

Issue [#11 — Controlli visuali per link e sezioni](https://github.com/AR-ITdev/htmlStudio/issues/11).

Modificare dal canvas destinazioni dei link, sfondi e spaziatura usando la selezione e i livelli della fase 3; mantenere testo e nome accessibile modificabili direttamente. Le immagini saranno collegate tramite la libreria asset della fase 5. Dipende da #10 e #16.

Implementata localmente nel commit `3bec4b1`; testata su Chrome, Edge, Firefox e WebKit.

### 5. Libreria di immagini e risorse

Issue [#12 — Immagini e risorse locali](https://github.com/AR-ITdev/htmlStudio/issues/12). Dipende dal formato #10 e si integra con i controlli visuali #11.

Importare, sostituire e riutilizzare risorse locali; conservare file e riferimenti nel `.hstudio` e includerli nell'export statico. Validare formati, collisioni e dimensioni; sanitizzare SVG prima dell'uso.

Piano dettagliato in [feature-immagini-risorse-locali.md](./feature-immagini-risorse-locali.md).

### 6. Sezioni e template riutilizzabili

Issue [#13 — Libreria di sezioni e template](https://github.com/AR-ITdev/htmlStudio/issues/13). I template personalizzati richiedono il formato #10.

Offrire preset di sezioni e pagina, ricerca e anteprima; consentire il riuso dei template personalizzati nel progetto locale. I preset non devono sostituire contenuti con dati dimostrativi inventati.

### 7. Verifiche prima dell'export

Issue [#14 — Verifiche SEO e accessibilità](https://github.com/AR-ITdev/htmlStudio/issues/14). La verifica completa di link e immagini richiede le fasi #11 e #12.

Mostrare avvisi azionabili su metadata, gerarchia dei titoli, link, testi alternativi, contrasto e risorse mancanti. Gli avvisi non bloccano l'export e l'analisi resta locale.

## Sequenza consigliata

1. Completare #9.
2. Definire e implementare #10.
3. Implementare #16 per introdurre il modello a livelli e la selezione multipla.
4. Implementare #11 e #12 nell'ordine concordato, rispettando le dipendenze.
5. Proseguire con #13 e completare #14 quando i controlli sugli asset sono disponibili.

Le issue #11 e #13 possono essere rivalutate come lavoro parallelo dopo #10 e #16 se le rispettive dipendenze non cambiano.

## Decisioni tecniche da chiudere

- Struttura e versionamento del manifest `.hstudio`, gestione delle versioni future e dei file corrotti.
- Applicazione dei limiti ai byte compressi, ai dati estratti o a entrambi.
- Configurazione e test della sanitizzazione SVG con DOMPurify, inclusi script, handler e riferimenti esterni.
- Modello degli elementi e regole responsive; proprietà ammesse nel bulk e rappresentazione dei valori misti.
- Modalità di creazione, aggiornamento e riuso dei template personalizzati.

## Stato

Roadmap approvata dall'utente il 2026-12-01; fase #9 implementata nel PR #15; #16, #11 e #12 implementate localmente. Limiti, conteggio asset e uso di DOMPurify per #12 approvati il 2026-12-01; resta da misurare il picco di memoria su un progetto al limite complessivo.
