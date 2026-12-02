# Feature: Libreria di sezioni e template

## Obiettivo

Riutilizzare preset di sezione e strutture di pagina, salvando i template personalizzati nel progetto locale `.hstudio`.

## Dipendenze

Editor visuale, livelli/selezione e formato `.hstudio` (#10, #16).

## Decisioni approvate

- La libreria offre preset di sezione e di pagina, con ricerca e anteprima della struttura.
- L'utente può salvare come template l'intera pagina o le sezioni selezionate.
- I template personalizzati restano nel progetto `.hstudio`; non viene introdotto un archivio globale, cloud o backend.
- L'inserimento aggiunge solo sezioni assenti, mantiene contenuti esistenti e segnala le sezioni già presenti.
- La sostituzione della pagina richiede conferma esplicita.
- I preset includono solo la struttura e i suggerimenti già previsti dall'editor; non aggiungono contenuti dimostrativi.
- Le modifiche applicate alla pagina usano la cronologia visuale e restano annullabili/ripristinabili.
- Il progetto conserva al massimo 50 template personali, con nomi fino a 80 caratteri.

## Criteri di accettazione

- La libreria ricerca preset e template personalizzati e mostra in anteprima i tipi e l'ordine delle sezioni.
- L'utente può applicare un preset di sezione o pagina senza rimuovere o sovrascrivere la pagina corrente.
- L'utente può salvare, riaprire e rimuovere template personali, sia dell'intera pagina sia delle sezioni selezionate.
- La sostituzione è preceduta da una conferma e l'annullamento/ripristino della modifica aggiorna il canvas.
- I progetti `.hstudio` v1–v10 si aprono con libreria personale vuota; la v11 valida i template e i riferimenti alle immagini.
- I template e le immagini restano nel progetto locale; nessun contenuto è inviato a servizi esterni.

## Stack

React, Next.js e TypeScript esistenti; formato `.hstudio` versionato.

## Status

[x] Completata nella branch `issue-13-14-stack`, basata su `issue-17-stack`.

Completata il: 2026-12-02.
Note: `.hstudio` v11 conserva template di pagina e di sezioni con stili, ordine, link e immagini referenziate; i progetti v1–v10 restano compatibili con libreria personale vuota. Inserimento, sostituzione confermata, salvataggio/riapertura e applicazione con undo/redo sono coperti dalla suite cross-browser (222 passati, 6 skip previsti); lint, TypeScript e build passano.
