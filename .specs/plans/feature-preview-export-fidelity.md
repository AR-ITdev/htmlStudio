# Feature: Fedeltà anteprima/export e viewport responsive

## Obiettivo

Garantire che una landing page esportata corrisponda all'anteprima e sia utilizzabile su schermi diversi.

## Dipendenze

Issue GitHub #17; dipende dal modello di elementi e livelli dell'issue #16.

## Ambito e criteri

- [x] Includere il meta viewport nell'HTML generato dall'editor visuale senza aggiungerlo implicitamente all'HTML importato.
- [x] Ridurre le divergenze tra canvas ed export condividendo le regole di rendering quando possibile.
- [x] Adattare l'anteprima alla larghezza effettiva del canvas.
- [x] Segnalare i contenuti segnaposto prima dell'esportazione, inclusi marker generati e frasi comuni nell'HTML importato.
- [x] Verificare nei test browser i file realmente esportati per temi, layout e larghezze rappresentative/intermedie.

## Stato

[x] Completata

Completata il: 2026-12-02

Note: il canvas React e il CSS standalone dell'export restano due output distinti; i valori e i breakpoint sono allineati e protetti da test browser su contenuti, stili calcolati e geometria (tolleranza 1 px) per 3 palette, 2 spaziature, 2 larghezze e tutti i principali browser supportati. Nessun overflow è stato rilevato.

## Riferimenti

- [Issue #17](https://github.com/AR-ITdev/htmlStudio/issues/17)
- [ADR](../../ADR.md)
