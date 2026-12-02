# Specifica funzionale — Editor web

## Stato

Approvata dall'utente il 2026-12-01. La generazione ZIP lato browser usa `fflate`, scelta approvata il 2026-12-01.

## Riferimenti

- ADR-001: elaborazione locale dei progetti
- Issue: [#1 — Definire le funzionalità dell'editor web](https://github.com/AR-ITdev/htmlStudio/issues/1)
- Brief locale del progetto

## Obiettivo

Consentire a persone che non sanno programmare di creare una landing page statica, modificarne struttura, contenuti e aspetto, controllare un'anteprima e scaricare i file del progetto.

## Utenti e principi

- L'utente principale non ha competenze di programmazione.
- L'editor visuale è il percorso principale; la modifica diretta del codice è facoltativa e avanzata.
- La scelta dell'attività aiuta a iniziare, ma non limita le personalizzazioni.
- I campi di contenuto iniziano vuoti e usano esempi e istruzioni; non inseriscono contenuti dimostrativi al posto dell'utente.
- I file del progetto vengono elaborati nel browser e non inviati all'hosting dell'app o a servizi esterni.

## Flusso principale

1. **Punto di partenza:** scegliere una delle sette famiglie di attività già definite nel brief. La selezione propone indicazioni pertinenti, senza vincolare la pagina.
2. **Struttura:** scegliere una struttura suggerita oppure una pagina vuota; prima di compilare i contenuti, aggiungere, rimuovere e riordinare le sezioni.
3. **Contenuti:** inserire e modificare testi nei campi guidati, con esempi contestuali e anteprima aggiornata.
4. **Aspetto:** personalizzare almeno palette e layout.
5. **Verifica ed esportazione:** controllare l'anteprima nei formati desktop, tablet e telefono; scaricare i file generati o il progetto ZIP.

La modalità avanzata consente di lavorare direttamente con HTML, CSS e JavaScript, con anteprima live. È separata dall'editor visuale e non richiede sincronizzazione bidirezionale dei campi. Se il codice modificato non può essere convertito senza perdita, il passaggio al visual editor deve avvisare l'utente e non scartare silenziosamente le modifiche.

## Importazione e ripresa

- L'utente può selezionare un file HTML locale e uno o più file CSS e JavaScript associati.
- L'importazione avviene nel browser; il contenuto non viene caricato sul server dell'app.
- I nomi che collidono dopo la normalizzazione necessaria all'esportazione vengono rifiutati con un errore esplicito.
- Cartelle, archivi ZIP in ingresso, immagini, font e altre risorse locali non sono supportati nella prima versione dell'editor.
- I riferimenti a risorse non importate sono conservati nel codice importato e segnalati; non vengono caricati nell'anteprima.
- Il salvataggio del lavoro è esplicito: l'utente scarica i file e li seleziona nuovamente per riprendere il progetto. Non è previsto il salvataggio automatico nel browser.
- L'anteprima non effettua richieste di rete per risorse esterne.

## Anteprima e codice importato

- L'anteprima riflette le modifiche visuali e permette di selezionare desktop, tablet o telefono.
- I testi visuali (nome dell'attività, titoli, descrizioni e pulsanti) si modificano direttamente nell'anteprima; non richiedono campi di input separati.
- Toolbar compatte a icone e menu contestuali espongono le azioni dell'editor senza sostituire il canvas con una scheda dedicata ai comandi.
- Le sezioni si possono riordinare tramite drag-and-drop e comandi accessibili da tastiera; il menu contestuale offre le azioni pertinenti alla selezione.
- La modalità codice avanzata aggiorna l'anteprima e l'esportazione; il passaggio al visual editor non deve causare perdita silenziosa di modifiche non convertibili.
- JavaScript importato non viene eseguito nell'anteprima; il codice esportato conserva il comportamento originale.
- L'anteprima blocca le richieste di rete originate dal progetto e disattiva i trigger di navigazione HTML.
- Errori di parsing, file mancanti o risorse non supportate devono essere comunicati chiaramente; non devono produrre una simulazione presentata come risultato completo.
- Le restrizioni dell'anteprima non modificano il funzionamento dei file esportati, che restano normali file statici destinati all'uso scelto dall'utente.

## Esportazione

- L'utente può scaricare HTML e CSS separati e JavaScript quando necessario.
- L'utente può scaricare un archivio ZIP contenente il progetto generato.
- I file esportati sono statici e non dipendono dall'applicazione per essere visualizzati.
- L'archivio ZIP viene generato nel browser con `fflate`, senza inviare i contenuti a servizi esterni.
- L'HTML generato dall'editor visuale include il meta viewport per l'adattamento ai dispositivi mobili; il codice HTML importato non viene modificato a questo scopo.
- Prima dell'esportazione visuale, l'editor segnala i contenuti non compilati e le pagine prive di sezioni, che verrebbero esportati con testi provvisori. L'avviso non blocca il download.

## Criteri di accettazione

- L'utente può completare il flusso guidato dalla scelta del punto di partenza alla revisione.
- L'utente può scegliere una struttura suggerita o vuota e aggiungere, rimuovere e riordinare sezioni prima di inserire contenuti.
- I contenuti inseriti aggiornano l'anteprima nei formati desktop, tablet e telefono.
- L'utente può importare un HTML con i CSS/JS associati selezionati localmente e riprendere la modifica senza inviare i file a servizi esterni.
- I file importati non attendibili non possono accedere all'interfaccia dell'editor né effettuare richieste di rete dall'anteprima; gli script non vengono eseguiti e i link non navigano.
- File associati mancanti, riferimenti a risorse non supportate ed errori di importazione sono segnalati chiaramente.
- L'utente può scaricare i file statici separati e il progetto ZIP.
- Chiudere o ricaricare l'app senza aver scaricato i file non viene presentato come salvataggio riuscito; l'utente è avvisato del lavoro non esportato.
- La web app supporta la versione corrente e la precedente di Chrome, Edge, Firefox e Safari.

## Stato delle verifiche browser

La CI verifica i canali installati di Chrome ed Edge e le build Playwright di Firefox e WebKit. WebKit non equivale a Safari reale; Safari e le versioni precedenti dei browser restano non verificate.

## Fuori scope

- Account, archiviazione cloud o elaborazione server-side dei progetti.
- Salvataggio automatico nel browser.
- Importazione di immagini, font, cartelle o archivi ZIP.
- Applicazione desktop Electron o Tauri.
- Distribuzione e hosting specifici della web app.

## Decisioni da confermare

Nessuna decisione aperta per il perimetro attualmente implementato.

## Evoluzione approvata e stato

Le funzioni seguenti sono approvate e tracciate nella roadmap:

- livelli responsive con modifica singola e multi-selezione; le modifiche bulk riguardano solo proprietà visuali condivisibili e non sostituiscono i contenuti unici (implementati in #16);
- fedeltà completa tra anteprima ed export mediante regole di rendering condivise e verifica a larghezze differenti;
- controlli contestuali per link, sfondi e spaziatura (implementati in #11); i controlli immagini si integrano con la libreria #12;
- fedeltà completa tra anteprima ed export mediante regole di rendering condivise e verifica a larghezze differenti;
- salvataggio e apertura espliciti del progetto editor in formato `.hstudio`;
- libreria di immagini e risorse locali (implementata in #12);
- sezioni e template riutilizzabili (implementati in #13; i template personali sono salvati nel progetto `.hstudio`);
- verifiche SEO e accessibilità non bloccanti prima dell'esportazione (implementate in #14).

Il pacchetto `.hstudio` è un archivio ZIP locale con manifest JSON e risorse, distinto dallo ZIP statico del sito. Sono supportati PNG, JPEG, WebP e GIF; gli SVG sono sanitizzati con DOMPurify prima dell'uso. I limiti sono 20 MiB per file sia compresso sia estratto, 100 MiB per archivio e totale estratto, 1 MiB per manifest e 10.000 voci per archivio; il progetto consente al massimo 200 immagini. La preview usa URL Blob locali; l'iframe sandboxed non abilita script e la CSP blocca richieste esterne. Il picco di memoria al limite massimo non è ancora stato misurato. Non sono introdotti autosalvataggio nel browser, cloud o backend. Struttura e validazione del manifest sono descritte nella specifica [editor-project-format.md](editor-project-format.md).

Il manifest `.hstudio` v11 conserva template personali per pagina intera o gruppi di sezioni selezionate; la ricerca e l'anteprima della libreria sono locali. I preset non aggiungono contenuti dimostrativi, l'inserimento non sovrascrive sezioni esistenti e la sostituzione richiede conferma. I progetti v1–v10 si aprono con la libreria personale vuota.

Il manifest v11 conserva la descrizione SEO; i progetti v1–v10 vengono migrati con descrizione vuota. La verifica pre-export analizza nel browser titolo, descrizione, gerarchia dei titoli, nomi accessibili, testi alternativi, contrasto WCAG 2.2 AA e risorse mancanti. Gli esiti sono navigabili, non bloccano né l'export statico né il salvataggio `.hstudio` e non inviano il progetto a servizi esterni.

Limiti e criteri di accettazione descritti sopra definiscono il perimetro corrente. La roadmap è in [feature-editor-enhancements-roadmap.md](../plans/feature-editor-enhancements-roadmap.md); la decisione sul formato è registrata in [ADR-002](../../ADR.md#adr-002--file-progetto-locale-hstudio).

Le proposte aggiuntive per un secondo passo e le relative verifiche, ancora da confermare, sono documentate in [editor-second-step.md](./editor-second-step.md).

## Cronologia visuale

La fase 1 della roadmap introduce Annulla/Ripristina per contenuti, attività, struttura, palette e spaziatura, con un massimo di 50 modifiche. Sono disponibili `Ctrl/Cmd+Z`, `Ctrl+Y` e `Ctrl/Cmd+Shift+Z`; una nuova modifica dopo un annullamento elimina il ramo di ripristino. Un'importazione riuscita azzera la cronologia visuale precedente. Le scorciatoie non intercettano input, contenuti `contenteditable` o la modalità codice, che conserva il proprio undo nativo.
