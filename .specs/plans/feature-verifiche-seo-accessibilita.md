# Feature: Verifiche SEO e accessibilità pre-export

## Obiettivo

Analizzare localmente la pagina prima dell'esportazione e guidare l'utente verso i contenuti o i controlli da correggere, senza bloccare il download.

## Dipendenze

Editor visuale, controlli contestuali e libreria asset (#11, #12).

## Decisioni tecniche

- Analizzare il documento HTML del progetto con `DOMParser`; il codice importato non viene eseguito.
- Verificare titolo e descrizione, gerarchia dei titoli, nomi accessibili di link e pulsanti, testi alternativi, contrasto e risorse mancanti.
- Usare i livelli WCAG 2.2 AA per il contrasto: 4,5:1 per testo normale e 3:1 per testo grande.
- Classificare gli esiti come errori o avvisi, indicando il controllo o l'elemento coinvolto.
- La descrizione SEO è modificabile nel pannello di esportazione e viene salvata in `.hstudio` v11; i progetti v1–v10 migrano con descrizione vuota.
- In modalità visuale gli esiti selezionano la sezione o portano al campo pertinente; in modalità codice portano all'anteprima isolata o al sorgente.
- Le immagini senza testo alternativo sono segnalate senza impedire export o salvataggio `.hstudio`.
- L'analisi non invia HTML, CSS, JavaScript o immagini a servizi esterni.

## Criteri di accettazione

- Esiti distinguono errori e avvisi e coprono metadata, struttura dei titoli, link, immagini, contrasto e risorse mancanti.
- Selezionare un esito porta all'elemento o al controllo corretto.
- Le correzioni aggiornano l'anteprima e l'export; l'utente può esportare anche con esiti aperti.
- L'analisi tratta il codice importato come non attendibile e resta interamente locale.
- Test verificano risultati positivi, avvisi, navigazione verso il controllo, persistenza della descrizione e export non bloccato.

## Stack

React, Next.js e TypeScript esistenti; DOM API native del browser.

## Status

[x] Completata e integrata nel branch candidato `feature/templates-quality`; suite E2E cross-browser 210 passati e 6 skip previsti, lint, TypeScript e build passano.
