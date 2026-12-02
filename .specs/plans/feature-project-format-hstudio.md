# Feature: Formato progetto locale `.hstudio`

## Obiettivo

Salvare e riaprire esplicitamente un progetto modificabile, distinto dallo ZIP statico esportato per il sito.

## Dipendenze

Editor visuale e modalità codice disponibili; modello iniziale pagina → sezioni → elementi definito per la successiva evoluzione a livelli.

## Decisioni approvate

- Archivio ZIP locale con manifest JSON versionato.
- Conservare lo stato visuale e, quando presente, la bozza HTML/CSS/JavaScript separata, insieme alla modalità attiva.
- Massimo 20 MiB per file, compresso e non compresso; 100 MiB per archivio e totale estratto; manifest da 1 MiB e massimo 10.000 voci.
- Apertura e salvataggio espliciti; un file non valido o di versione futura non sostituisce il progetto corrente.
- Nessun autosalvataggio, backend o caricamento remoto.

## Specifica

La struttura iniziale del manifest v1, le migrazioni fino alla versione corrente v10 e la validazione sono documentate in [editor-project-format.md](../specs/editor-project-format.md).

## Verifiche

- Round-trip di progetti visuali e di bozze codice.
- Rifiuto di archivi malformati, percorsi non ammessi, duplicati, dimensioni oltre i limiti e versioni non supportate.
- Nessuna modifica allo stato corrente se l'apertura fallisce o viene annullata.
- Test browser in Chrome, Edge, Firefox e WebKit; preview codice sempre sandboxed.

## Status

[x] Completata

Completata il: 2026-12-01.

Note: allineati i limiti storici di 20 MiB per file compresso/estratto, 100 MiB per archivio/totale estratto, manifest da 1 MiB e 10.000 voci. Il formato è stato evoluto dalle issue successive fino alla v10, mantenendo le migrazioni v1–v9. La v10 aggiunge la libreria di immagini locali e le relative validazioni. Verifica E2E dei limiti compressi e del numero di voci; salvataggio, ripristino, file corrotti e contenuti visuali/codice verificati su quattro browser.

## Issue

[#10 — Formato `.hstudio`](https://github.com/AR-ITdev/htmlStudio/issues/10)
