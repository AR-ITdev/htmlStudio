# Specifica — Progetto editor `.hstudio`

## Stato

Formato v11; sono supportate le migrazioni da v1 a v10.

## Archivio

`.hstudio` è un archivio ZIP locale, distinto dallo ZIP statico del sito. Il manifest corrente usa `format: "hstudio"` e `version: 11`; versioni future o non valide vengono rifiutate senza sostituire il progetto aperto. Ogni versione successiva conserva la lettura delle precedenti tramite migrazioni esplicite.

```text
manifest.json
files/html/main.html
files/css/0.css                 # eventuale, indicizzato dal manifest
files/js/0.js                   # eventuale, indicizzato dal manifest
files/images/<id>.<estensione>  # immagini binarie locali, indicizzate dal manifest
```

Il manifest conserva la modalità dell'editor, lo stato visuale e i riferimenti alla bozza HTML/CSS/JavaScript e alle immagini. I nomi visualizzati sono metadati; i percorsi interni sono generati dall'app. Le immagini sono byte binari, non Base64.

### Evoluzione dello stato visuale

- **v1:** stato visuale iniziale e riferimenti ai file HTML/CSS/JavaScript.
- **v2:** identificativi dei livelli nascosti.
- **v3:** allineamento desktop per sezione, rappresentato come valore singolo.
- **v4:** override di allineamento per desktop, tablet e telefono.
- **v5:** override responsive della spaziatura interna delle sezioni.
- **v6:** ordine personalizzato dei contenuti testuali all'interno delle sezioni.
- **v7:** override di colore e dimensione relativa del testo per sezioni e singoli elementi.
- **v8:** livelli bloccati, con blocco ereditato dai discendenti della sezione.
- **v9:** ruoli di sfondo per le sezioni e destinazioni sicure per i pulsanti, con scelta di apertura nella stessa scheda o in una nuova scheda.
- **v10:** libreria di immagini locali e assegnazioni di immagini accessibili alle sezioni.
- **v11:** template personali di pagina o gruppi di sezioni e descrizione SEO.

Le versioni precedenti inizializzano i campi introdotti successivamente con i rispettivi valori predefiniti. I progetti v1–v9 vengono caricati con libreria immagini e assegnazioni vuote; i progetti v1–v10 vengono caricati con template personali vuoti e descrizione SEO vuota. Gli ordini v6 devono contenere tutti e soli i campi previsti per la sezione, senza duplicati. Gli stili v7 sono salvati in `layerTextStyles`, indicizzati dagli ID stabili di sezione o elemento; sono ammessi i colori `ink`, `muted`, `accent` e `light` e le dimensioni relative `small`, `normal` e `large`. Le proprietà assenti ereditano lo stile del contenitore o quello predefinito; una dimensione esplicita dell'elemento sostituisce quella ereditata, senza moltiplicarsi con essa. Nella v8 il campo `lockedLayerIds` è obbligatorio e contiene ID di livelli validi e distinti; i progetti v1–v7, che non includono il campo, inizializzano il valore vuoto. Nella v9 sono obbligatori `sectionBackgrounds` e `sectionButtonLinks`; le versioni v1–v8 inizializzano entrambi vuoti.

`sectionBackgrounds` associa alle sezioni attive uno dei ruoli `paper`, `ink` o `accent`, ereditati dalla palette del progetto. `sectionButtonLinks` può contenere solo sezioni con un pulsante e memorizza un URL sicuro e il booleano `openInNewTab`. Sono ammessi URL `http`/`https`, `mailto`, `tel` e percorsi o ancore locali; sono rifiutati schemi eseguibili, URL web con credenziali e destinazioni protocol-relative. I link aperti in una nuova scheda vengono esportati con `rel="noopener noreferrer"`.

Il loader rifiuta stili associati a livelli non presenti nella pagina, proprietà o valori non supportati, ID di blocco duplicati o non presenti nella pagina e collegamenti con URL non sicuri o associati a sezioni senza pulsante.

La v10 aggiunge `images`, un elenco di identificativi, nomi, MIME type e percorsi interni `files/images/<id>.<estensione>`. `visual.sectionImages` associa alle sezioni attive un'immagine esistente e un testo alternativo non vuoto. I byte immagine sono validati in base a estensione, MIME type e firma; gli SVG sono sanificati prima del salvataggio. Il loader rifiuta riferimenti o nomi duplicati, immagini mancanti o non dichiarate e assegnazioni non valide.

La v11 aggiunge `customTemplates` al manifest e `visual.metaDescription` allo stato visuale. Ogni template contiene una pagina o un gruppo di sezioni con i relativi stili, ordine, link e riferimenti alle immagini già incluse nel progetto. Il loader valida template, nomi, limiti e riferimenti agli asset; i progetti v1–v10 inizializzano la libreria personale vuota e la descrizione SEO vuota.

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
