# Roadmap: Funzioni avanzate del workspace

## Obiettivo

Estendere il workspace visuale con cronologia, modifica delle proprietà, gestione delle risorse e strumenti di qualità, mantenendo elaborazione locale e anteprima sicura. Le fasi sono separate dal PR #8 e dalle sue modifiche.

Le integrazioni proposte per il secondo passo, i criteri di verifica e le decisioni ancora da confermare sono raccolti in [editor-second-step.md](../specs/editor-second-step.md). Il documento non anticipa l'implementazione né modifica le decisioni approvate sotto.

## Decisioni approvate

- Il progetto dell'editor si salva e si riapre esplicitamente come `.hstudio`: un archivio ZIP con manifest JSON e risorse, distinto dallo ZIP statico del sito.
- Immagini supportate: PNG, JPEG, WebP e GIF; SVG solo dopo sanitizzazione.
- Limiti: 20 MB per risorsa e 100 MB per progetto. Il criterio compresso/decompresso è da definire nella fase del formato.
- Nessun autosalvataggio nel browser, cloud o backend; i file restano locali.
- L'anteprima non carica risorse esterne e continua a trattare i file importati come non attendibili.

## Fasi

### 0. Fedeltà dell'anteprima e dell'export

Issue [#17 — Fedeltà anteprima/export e viewport responsive](https://github.com/AR-ITdev/htmlStudio/issues/17).

Garantire che il sito esportato riproduca il canvas alle diverse larghezze e sia utilizzabile su telefono. Introdurre regole di rendering condivise, test sui file effettivamente esportati e avvisi sui contenuti non compilati. Il meta viewport e l'avviso sui contenuti provvisori sono implementati; la condivisione degli stili e la verifica completa della fedeltà restano da realizzare.

### 1. Cronologia e scorciatoie

Issue [#9 — Cronologia Annulla/Ripristina](https://github.com/AR-ITdev/htmlStudio/issues/9).

Tracciare fino a 50 modifiche a contenuti, attività, sezioni, palette e spaziatura; azzerare la cronologia visuale quando un'importazione riesce; aggiungere undo/redo accessibile e scorciatoie che non interferiscano con input, contenteditable e modalità codice. Implementata nel PR [#15](https://github.com/AR-ITdev/htmlStudio/pull/15).

### 2. Formato progetto locale

Issue [#10 — Formato `.hstudio`](https://github.com/AR-ITdev/htmlStudio/issues/10).

Definire manifest versionato, regole di compatibilità e validazione del pacchetto. Il salvataggio e l'apertura sono operazioni esplicite; l'importazione di un progetto non deve sostituire lo stato corrente in caso di errore.

### 3. Livelli responsive e modifica singola e bulk

Issue [#16 — Livelli responsive e modifica singola e bulk](https://github.com/AR-ITdev/htmlStudio/issues/16).

Introdurre un modello gerarchico di elementi e un pannello livelli sincronizzato con la selezione sul canvas. Consentire inserimento, duplicazione, eliminazione, riordino e raggruppamento degli elementi; prevedere blocco e visibilità dei livelli, indicatori di trascinamento e alternative da tastiera. La modifica può interessare un elemento o una selezione multipla; le modifiche bulk si applicano solo a proprietà visuali condivisibili e mostrano esplicitamente i valori misti. Il layout resta responsive, non basato su coordinate assolute. Dipende da #9 e dal modello condiviso con #10 e fornisce la selezione per #11.

Prevedere layout automatici a righe e colonne, regolazioni e indicazioni per il dispositivo corrente, eredità dei valori con possibilità di ripristino, anteprima a larghezza regolabile e avvisi per contenuti tagliati o controlli troppo piccoli. Le regole esatte di breakpoint, ereditarietà e operazioni consentite sono da progettare prima dell'implementazione.

### 4. Controlli visuali contestuali

Issue [#11 — Controlli visuali per link e sezioni](https://github.com/AR-ITdev/htmlStudio/issues/11).

Modificare dal canvas destinazioni dei link, sfondi e spaziatura usando la selezione e i livelli della fase 3; mantenere testo e nome accessibile modificabili direttamente. Le immagini saranno collegate tramite la libreria asset della fase 5. Dipende da #10 e #16.

Prevedere controlli per tipografia, colori e allineamento, con impostazioni globali e personalizzazioni individuali. I link devono consentire destinazioni a sezioni, siti, email o telefono con validazione e indicazioni comprensibili.

### 5. Libreria di immagini e risorse

Issue [#12 — Immagini e risorse locali](https://github.com/AR-ITdev/htmlStudio/issues/12). Dipende dal formato #10 e si integra con i controlli visuali #11.

Importare, sostituire e riutilizzare risorse locali; conservare file e riferimenti nel `.hstudio` e includerli nell'export statico. Validare formati, collisioni e dimensioni; sanitizzare SVG prima dell'uso.

Prevedere ritaglio, proporzioni, posizione dell'immagine e testo alternativo, senza richiedere servizi esterni.

### 6. Sezioni e template riutilizzabili

Issue [#13 — Libreria di sezioni e template](https://github.com/AR-ITdev/htmlStudio/issues/13). I template personalizzati richiedono il formato #10.

Offrire preset di sezioni e pagina, ricerca e anteprima; consentire il riuso dei template personalizzati nel progetto locale. I preset non devono sostituire contenuti con dati dimostrativi inventati.

I componenti pronti devono essere composti da elementi modificabili singolarmente. L'avvio guidato deve rimanere facoltativo e le azioni principali non devono dipendere esclusivamente dal tasto destro.

### 7. Verifiche prima dell'export

Issue [#14 — Verifiche SEO e accessibilità](https://github.com/AR-ITdev/htmlStudio/issues/14). La verifica completa di link e immagini richiede le fasi #11 e #12.

Mostrare avvisi azionabili su metadata, gerarchia dei titoli, link, testi alternativi, contrasto e risorse mancanti. Gli avvisi non bloccano l'export e l'analisi resta locale.

## Sequenza consigliata

1. Completare #9 e la fedeltà anteprima/export #17.
2. Progettare insieme il modello degli elementi di #16 e il formato #10, quindi implementare il salvataggio.
3. Implementare #16 per introdurre il modello a livelli e la selezione multipla.
4. Implementare #11 e #12 nell'ordine concordato, rispettando le dipendenze.
5. Proseguire con #13 e completare #14 quando i controlli sugli asset sono disponibili.

Le issue #11 e #13 possono essere rivalutate come lavoro parallelo dopo #10 e #16 se le rispettive dipendenze non cambiano.

## Decisioni tecniche da chiudere

- Struttura e versionamento del manifest `.hstudio`, gestione delle versioni future e dei file corrotti.
- Applicazione dei limiti ai byte compressi, ai dati estratti o a entrambi.
- Politica e test di sanitizzazione SVG, inclusi script, handler e riferimenti esterni.
- Modello degli elementi e regole responsive; proprietà ammesse nel bulk e rappresentazione dei valori misti.
- Regole di ereditarietà tra breakpoint, valori modificabili per dispositivo e verifica delle larghezze intermedie.
- Modalità di creazione, aggiornamento e riuso dei template personalizzati.
- Eventuali moduli di contatto con invio effettivo richiedono un servizio separato e una decisione esplicita: lo ZIP statico da solo non invia messaggi.

## Stato

Roadmap approvata dall'utente il 2026-12-01; fase #9 implementata nel PR #15; fase #16 aggiunta per livelli responsive e modifica singola/bulk.
