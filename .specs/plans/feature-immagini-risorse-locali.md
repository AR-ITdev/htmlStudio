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
- Un test browser importa, salva e riapre una risorsa da 20 MiB esatti; altri test verificano il rifiuto oltre 20 MiB e oltre 200 immagini. I limiti complessivi di 100 MiB sono applicati in importazione, export e apertura; la misura del picco resta fuori dalla CI.

## Stack

React, Next.js e TypeScript esistenti; `fflate` per gli archivi locali; DOMPurify approvato per la sanitizzazione SVG.

## Status

[x] Implementata nel formato `.hstudio` v10 mantenendo le feature v8/v9 e i limiti concordati; TypeScript, lint, build e suite E2E cross-browser sono verdi. Benchmark manuale su Windows/Chrome con cinque PNG validi da 19,9 MiB ciascuno (archivio .hstudio da circa 99,5 MiB), uno con chunk ancillary ripetitivo e uno casuale: baseline 1.472 MiB working set / 1.253 MiB private peak; versione ottimizzata 1.462 / 1.194 MiB. Picchi aggregati del processo Chrome e discendenti, campionati ogni 100 ms durante due round-trip; stime specifiche di questa macchina e di questa misura, non soglie garantite né target CI.

Il tempo di apertura è stato 292–311 ms nella baseline e 295–315 ms nell'ottimizzata. L'export del fixture casuale è sceso da 805 a 472 ms, con output ZIP sostanzialmente invariato (104.357.984 contro 104.336.834 byte); sul fixture ripetitivo è passato da 334 a 474 ms e da 105.866 a 104.336.811 byte. Il fixture ancillary sintetico è valido PNG ma non rappresenta una fotografia tipica; il risultato evidenzia il trade-off del non ricomprimere raster già compressi.

## Issue

[#12 — Immagini e risorse locali](https://github.com/AR-ITdev/htmlStudio/issues/12)
