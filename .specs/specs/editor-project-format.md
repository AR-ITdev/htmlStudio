# Specifica — Progetto editor `.hstudio`

## Stato

Formato v1 approvato e implementato.

## Archivio

`.hstudio` è un archivio ZIP locale, distinto dallo ZIP statico del sito. Il manifest v1 usa `format: "hstudio"` e `version: 1`; versioni future o non valide vengono rifiutate senza sostituire il progetto aperto.

```text
manifest.json
files/html/main.html
files/css/0.css                 # eventuale, indicizzato dal manifest
files/js/0.js                   # eventuale, indicizzato dal manifest
```

Il manifest conserva la modalità dell'editor, lo stato visuale e i riferimenti alla bozza HTML/CSS/JavaScript. I nomi visualizzati sono metadati; i percorsi interni sono generati dall'app. Le immagini saranno aggiunte nella fase asset #12.

## Limiti

- Massimo 20 MiB per file, sia compresso sia dopo l'estrazione.
- Massimo 100 MiB per archivio compresso e per totale estratto.
- Manifest limitato a 1 MiB, compresso e non compresso.
- Massimo 10.000 voci per archivio, manifest incluso.

I limiti si applicano sia al salvataggio sia all'apertura. La validazione delle dimensioni dichiarate precede l'estrazione; i file restano in memoria nel browser e non vengono estratti sul filesystem.

## Validazione e recupero

- Rifiutare entry duplicate, percorsi assoluti o con segmenti `.`/`..`, file non dichiarati e file dichiarati mancanti.
- Validare enum, sezioni, contenuti e riferimenti prima di applicare qualsiasi modifica.
- Non eseguire JavaScript importato nell'anteprima isolata.
- Errori o annullamento dell'apertura lasciano intatto lo stato corrente.
- Ogni cambiamento incompatibile incrementa `version` e richiede una migrazione esplicita.

## Riferimenti

- [ADR-002](../../ADR.md#adr-002--file-progetto-locale-hstudio)
- [Roadmap delle funzioni avanzate](../plans/feature-editor-enhancements-roadmap.md)
