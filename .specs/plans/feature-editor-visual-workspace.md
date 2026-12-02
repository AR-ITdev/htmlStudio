# Feature: Workspace visuale diretto

## Obiettivo

Trasformare `/studio` da flusso a passaggi e pannelli affiancati in un workspace centrato sulla landing page, con comandi rapidi e modifica inline.

## Dipendenze

Editor web in `web/`; issue #7 dipende dal comportamento di importazione/esportazione definito nell'issue #5.

## Output atteso

Canvas visuale modificabile direttamente, toolbar compatte a icone, strumenti contestuali, riordino drag-and-drop delle sezioni e pannelli comando richiamabili senza sostituire l'anteprima.

## Criteri di accettazione

- I contenuti visuali si modificano direttamente nel canvas; non ci sono campi separati per brand, titoli, testi o pulsanti.
- Toolbar a icone e pannelli richiamabili gestiscono attività, struttura, stile, modalità codice, importazione, dispositivi ed esportazione.
- Le icone hanno nome accessibile e tooltip.
- Le sezioni si riordinano trascinandole e con comandi accessibili da tastiera.
- Il tasto destro apre un menu contestuale con le azioni applicabili alla pagina o alla sezione.
- Il drag-and-drop dei file locali avvia l'importazione esistente.
- Import/export e anteprima isolata mantengono il comportamento di sicurezza attuale; JavaScript importato non viene eseguito.
- Test browser coprono modifica inline, ordinamento, menu contestuale e regressioni import/export.

## Status

[x] Completato

## Issue

[#7 — Editor visuale: toolbar, drag-and-drop e modifica inline](https://github.com/AR-ITdev/htmlStudio/issues/7)
