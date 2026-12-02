# ADR-001 — Elaborazione locale dei progetti

## Stato

Approvato dall'utente il 2026-12-01; aggiornato il 2026-12-01.

## Data

2026-12-01

## Contesto

Landing Builder è destinato a persone che vogliono creare landing page statiche senza programmare. L'utente deve poter partire da una struttura guidata, modificare contenuti e aspetto, visualizzare l'anteprima e ottenere file HTML, CSS e JavaScript.

La prima versione completa sarà una web app accessibile online. I file dei progetti devono però restare sul computer dell'utente: per riprendere un lavoro, l'utente seleziona i file locali nell'app. In futuro è prevista una versione desktop tramite Electron o Tauri, scelta non ancora effettuata.

Il prototipo iniziale è separato dalla web app definitiva ed è realizzato con HTML, CSS e JavaScript statici, senza generazione, importazione o salvataggio effettivi dei progetti.

## Decisioni approvate

1. **Interfaccia web:** la versione web usa React, Next.js e Tailwind CSS, come già indicato nel brief.
2. **Elaborazione client-side:** importazione, modifica, anteprima e generazione dei progetti avvengono nel browser dell'utente. L'app non invia i contenuti dei progetti a server o servizi esterni e non richiede un backend per conservarli.
3. **File locali:** i file generati vengono scaricati sul computer. Per riprendere un progetto, l'utente seleziona nell'app il file HTML e i relativi file CSS e JavaScript.
4. **Formati di esportazione:** l'app completa offre file HTML, CSS e JavaScript separati e un archivio ZIP. Il browser genera l'archivio localmente con `fflate`.
5. **Anteprima isolata:** l'HTML e il CSS importati vengono mostrati in un iframe sandboxed; JavaScript importato non viene eseguito nell'anteprima, ma resta modificabile ed esportabile. Il sandbox abilita solo `allow-same-origin` per caricare URL Blob locali, senza `allow-scripts`; la CSP permette immagini solo da `blob:` e blocca richieste esterne. I riferimenti a risorse non importate non vengono caricati e i trigger HTML di navigazione sono disattivati.
6. **Accesso alla prima versione:** la web app è online e richiede una connessione per essere aperta. Questo non implica che i progetti vengano caricati su server: l'elaborazione dei file resta nel browser.
7. **App desktop futura:** Electron o Tauri restano alternative da valutare in una fase successiva. Le funzionalità di generazione e gestione dei contenuti dovranno poter essere riutilizzate senza dipendere dall'host desktop scelto.

## Alternative considerate

- **Elaborare o salvare i progetti su un backend:** non scelto, perché contrasta con il requisito di elaborazione locale e introduce dipendenze esterne per i file dell'utente.
- **Sviluppare prima l'app desktop:** non scelto per la prima versione; il brief stabilisce che il primo prodotto completo sarà una web app.
- **Scegliere ora Electron o Tauri:** rinviato, perché la versione desktop è prevista per una fase successiva.

## Conseguenze

- L'app può essere distribuita online senza usare un server per elaborare o conservare i progetti.
- Dopo aver chiuso o ricaricato l'app, per continuare il lavoro l'utente deve selezionare nuovamente i file salvati sul computer.
- Importazione e anteprima devono rispettare i limiti e le capacità dei browser e trattare il codice caricato come non attendibile; le risorse esterne non sono disponibili nell'anteprima.
- Il prototipo statico può illustrare il flusso, ma non deve presentare come funzionanti importazione, salvataggio, generazione o esportazione.
- La generazione ZIP client-side usa `fflate`; l'hosting della web app e la tecnologia desktop non sono ancora decisi.

## Decisioni ancora aperte

- Definire hosting e modalità di distribuzione della web app Next.js.
- Verificare Safari reale e le versioni precedenti dei browser: non sono coperte dai test attuali.
- Scegliere tra Electron e Tauri per la futura applicazione desktop.
- Valutare Electron e Tauri per la futura applicazione desktop.

## Riferimenti

- Brief locale in `../brief.md` (resta fuori dal repository).
- [index.html](./index.html)
- [studio.html](./studio.html)
- [README dell'app web](./web/README.md)

# ADR-002 — File progetto locale `.hstudio`

## Stato

Approvato dall'utente il 2026-12-01; formato e limiti definiti nell'issue #10.

## Contesto

Il workspace visuale permette di esportare il sito come HTML/CSS/JavaScript e ZIP statico, ma questo output non conserva tutti i dati strutturati necessari per riaprire il lavoro nell'editor. La prossima evoluzione deve inoltre poter conservare risorse locali e template senza introdurre un servizio di archiviazione.

## Decisioni approvate

1. Il progetto modificabile viene salvato e riaperto esplicitamente tramite un archivio locale `.hstudio`, distinto dallo ZIP del sito esportato.
2. L'archivio contiene un manifest JSON versionato e le risorse locali del progetto; struttura e regole di compatibilità sono definite nella specifica `.hstudio`.
3. Apertura, modifica e salvataggio restano nel browser. Non sono introdotti cloud, backend o autosalvataggio nel browser.
4. Le immagini supportate sono PNG, JPEG, WebP e GIF. SVG è ammesso solo dopo sanitizzazione con DOMPurify; l'input non sanificato non viene conservato, mostrato o esportato.
5. I limiti sono 20 MiB per file sia compresso sia estratto, 100 MiB per archivio e totale estratto, 1 MiB per il manifest e 10.000 voci per archivio; sono ammesse al massimo 200 immagini per progetto.
6. La decodifica ZIP e la preview restano locali; la preview usa URL Blob per le immagini e non carica risorse esterne.
7. La preview continua a trattare gli input importati come non attendibili. Il picco di memoria su un progetto al limite non è ancora stato misurato.
8. I template personali di pagina e di gruppi di sezioni sono conservati nel manifest `.hstudio` v11 e possono riferirsi alle immagini già incluse nello stesso progetto.
9. Il manifest v11 conserva la descrizione SEO. Le verifiche SEO e accessibilità sono eseguite localmente sul documento e sull'anteprima isolata; gli esiti, inclusi gli alt mancanti, non impediscono di salvare o esportare il progetto.

## Alternative considerate

- **Riutilizzare lo ZIP statico del sito:** non scelto, perché non conserva lo stato strutturato dell'editor.
- **Un JSON con risorse incorporate in Base64:** non scelto, perché aumenta la dimensione e non è adatto alla gestione di più asset.
- **Salvataggio automatico locale o cloud:** non scelto; il salvataggio resta esplicito e i progetti non vengono inviati a server.
- **Importare ZIP generici:** non scelto; l'app accetterà il formato progetto definito e ne validerà struttura e contenuti.

## Conseguenze

- La issue #10 definisce manifest, versione, percorsi interni, limiti e validazione del pacchetto; la issue #12 estende il formato per conservare gli asset locali.
- Le issue #13 e #14 estendono il formato corrente alla versione 11 per conservare template personali e descrizione SEO; le versioni v1–v10 restano apribili tramite migrazioni.
- La gestione degli asset applica i limiti approvati e include test per input corrotti, collisioni, riferimenti esterni e SVG non sicuri.
- I template sono inclusi solo nel progetto `.hstudio`; l'inserimento conserva le sezioni esistenti, mentre la sostituzione richiede conferma.
- DOMPurify è usato lato client per sanitizzare SVG; le immagini locali usano URL Blob e le risorse esterne continuano a non essere caricate nella preview.
- Lo ZIP statico di esportazione e il pacchetto `.hstudio` restano flussi distinti.
- Le funzioni approvate sono suddivise nella roadmap in `.specs/plans/feature-editor-enhancements-roadmap.md`.
