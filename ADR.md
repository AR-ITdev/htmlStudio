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
5. **Anteprima isolata:** l'HTML e il CSS importati vengono mostrati in un iframe isolato; JavaScript importato non viene eseguito nell'anteprima, ma resta modificabile ed esportabile. I riferimenti a risorse non importate non vengono caricati e i trigger HTML di navigazione sono disattivati.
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
