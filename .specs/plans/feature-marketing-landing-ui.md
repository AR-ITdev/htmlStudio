# Feature: Evoluzione UI della landing promozionale

## Riferimenti

- Issue [#21 — Evolvere la landing di presentazione](https://github.com/AR-ITdev/htmlStudio/issues/21)
- Specifica [UI della landing promozionale](../specs/marketing-landing-ui.md)

## Obiettivo

Rendere la landing statica più coerente con l'identità visiva di sites.ar-it, preservando contenuti, sezioni, link e stato dimostrativo.

## Perimetro

- Aggiornare solo gli stili della landing in `styles.css`; `index.html` resta invariato perché contenuti, destinazioni e struttura soddisfano già i criteri.
- Non modificare `studio.html`, `studio.js`, `web/` o la logica del configuratore.
- Non riutilizzare logo o asset del sito di riferimento.

## Criteri di accettazione

- Palette blu profondo/oro e superfici chiare coerenti, con gerarchia tipografica più leggibile.
- Navigazione e layout utilizzabili su desktop e mobile, senza overflow orizzontale.
- Focus visibile, contrasto e `prefers-reduced-motion` preservati.
- Testi, link, sezioni e disclaimer della demo invariati.

## Verifiche

- Preview browser a 1440×1000 e 390×844; controllo aggiuntivo a 320 px.
- Navigazione e destinazioni degli anchor presenti; nessun overflow orizzontale.
- Verificati focus da tastiera, contrasto delle coppie colore principali e riduzione delle transizioni.
- Apertura di `studio.html` per verificare che la palette della demo interattiva non cambi.

## Stato

[x] Completata il 2026-12-02. La pagina mantiene la struttura e i contenuti originali; l'identità visiva è stata aggiornata in modo circoscritto alla landing.
