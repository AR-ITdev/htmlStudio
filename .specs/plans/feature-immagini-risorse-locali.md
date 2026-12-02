# Feature: Immagini e risorse locali

## Obiettivo

Consentire di importare, sostituire, riutilizzare e rimuovere immagini locali, mantenendo i riferimenti nel progetto `.hstudio` e includendo i file nell'esportazione statica.

## Dipendenze

Formato `.hstudio` (#10) e controlli visuali contestuali (#11).

## Decisioni approvate

- Formati raster: PNG, JPEG, WebP e GIF.
- SVG ammessi solo dopo sanitizzazione con DOMPurify; l'input originale non sanificato non viene usato o conservato.
- Massimo 20 MiB per risorsa, sia compressa sia estratta; 100 MiB per il progetto, sia compresso sia estratto.
- Massimo 200 immagini e 10.000 voci per progetto; manifest massimo 1 MiB.
- Elaborazione, preview e sanitizzazione locali; non caricare risorse esterne.
- Evitare Base64 persistente; conservare i byte binari e includerli direttamente nell'archivio e nell'export.

## Criteri di accettazione

- L'utente può selezionare o trascinare più immagini supportate, vedere i file presenti, sostituire una risorsa e riutilizzarla in più sezioni.
- Le immagini assegnate alle sezioni richiedono un testo alternativo; il canvas e l'HTML esportato mantengono il nome accessibile.
- I file non supportati, i nomi duplicati o normalizzati in collisione, i file oltre 20 MB, oltre 200 immagini o i progetti oltre i limiti sono rifiutati con un errore chiaro.
- Un SVG viene sanificato prima della preview, del salvataggio o dell'export; script, handler, `foreignObject` e riferimenti esterni non sopravvivono.
- La preview usa solo risorse locali e continua a bloccare JavaScript e richieste di rete importate.
- `.hstudio` conserva immagini e riferimenti, migra i progetti precedenti senza asset e rifiuta archivi corrotti o con dimensioni espanse oltre i limiti.
- L'export statico include ogni risorsa utilizzata una sola volta e aggiorna i riferimenti HTML/CSS senza collisioni di nome.
- Test browser verificano importazione, sostituzione, riuso, rimozione, round-trip `.hstudio`, export, SVG ostili, collisioni e limiti di dimensione/conteggio.
- Un test browser importa, salva e riapre una risorsa da 20 MiB esatti; altri test verificano il rifiuto oltre 20 MiB e oltre 200 immagini. I limiti complessivi di 100 MiB sono applicati in importazione, export e apertura; la misurazione del picco di memoria su progetti massimi resta fuori dalla CI.

## Stack

React, Next.js e TypeScript esistenti; `fflate` per gli archivi locali; DOMPurify approvato per la sanitizzazione SVG.

## Status

[x] Implementata nel formato `.hstudio` v10 mantenendo le feature v8/v9 e i limiti concordati; TypeScript, lint, build e suite E2E cross-browser sono verdi. La misurazione del picco di memoria su un progetto da 100 MiB resta da eseguire su un ambiente di riferimento.

## Issue

[#12 — Immagini e risorse locali](https://github.com/AR-ITdev/htmlStudio/issues/12)
