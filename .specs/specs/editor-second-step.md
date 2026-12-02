# Specifica proposta — Editor visuale completo

## Stato e perimetro

Documento di lavoro per un secondo passo di sviluppo, non una descrizione di funzioni già disponibili. Le integrazioni e i criteri proposti qui vanno confermati e suddivisi in attività prima di essere implementati. Le decisioni già approvate sono riportate nella [roadmap](../plans/feature-editor-enhancements-roadmap.md) e nella [specifica corrente](./editor-functionality.md). L'attività documentale è tracciata nell'[#19](https://github.com/AR-ITdev/htmlStudio/issues/19).

L'obiettivo rimane creare una **landing page statica** senza programmare: un'interazione visuale familiare, simile a un programma di presentazione, ma con struttura e comportamento propri del web. L'editor avanzato di codice è facoltativo e distinto; non si promette la conversione automatica di qualunque sito importato in elementi visuali.

## Vincoli già approvati

- Elaborazione dei progetti nel browser, senza invio di contenuti a server o servizi esterni.
- Salvataggio e apertura espliciti in `.hstudio`, distinti dall'esportazione statica; niente cloud o autosalvataggio nel browser.
- PNG, JPEG, WebP e GIF; SVG solo dopo sanitizzazione. Limiti di 20 MB per risorsa e 100 MB per progetto; criterio compresso/decompresso da definire in [#10](https://github.com/AR-ITdev/htmlStudio/issues/10).
- L'anteprima non carica risorse esterne e il codice importato resta non attendibile; JavaScript importato non viene eseguito nella preview.

## 1. Percorso completo senza codice

Proposta: consentire a un utente di creare una pagina da una struttura vuota o da un modello, inserire e modificare elementi, controllare il risultato, salvare il progetto e riaprirlo per continuare il lavoro, quindi esportare il sito. L'avvio guidato è facoltativo e usa esempi come suggerimenti, non come contenuti reali precompilati.

Il passaggio dalla modifica visuale al codice e viceversa deve spiegare l'eventuale perdita di sincronizzazione. L'importazione HTML/CSS/JS rimane un percorso di codice separato: non presentarla come progetto visuale modificabile se non è stata realizzata una conversione affidabile.

## 2. Oggetti, selezione e livelli

Base prevista in [#16](https://github.com/AR-ITdev/htmlStudio/issues/16), da integrare con [#11](https://github.com/AR-ITdev/htmlStudio/issues/11):

- Un progetto contiene sezioni e singoli elementi identificabili stabilmente, anche ripetuti: almeno testo, immagine, pulsante/link e contenitore. Il modello concreto dei componenti è da progettare.
- Canvas e pannello livelli condividono la selezione. Una selezione singola permette modifica del contenuto e delle proprietà di quell'elemento; inserimento, duplicazione, riordino, rimozione e raggruppamento agiscono sugli oggetti selezionati.
- Una selezione multipla applica soltanto proprietà visuali compatibili, mostra i valori diversi come *misti* e non modifica i testi, le destinazioni dei link o i testi alternativi individuali.
- Livelli bloccati o nascosti devono essere riconoscibili e reversibili. Distinguere il blocco di modifica nell'editor dalla visibilità nel sito esportato.
- Sovrapposizione e ordine dei livelli devono avere effetti espliciti; il normale posizionamento utilizza contenitori e vincoli responsive, non coordinate assolute di una slide.
- Per le operazioni principali esistono alternative al trascinamento e al tasto destro, inclusa la tastiera. Operazioni distruttive o applicate a più oggetti sono comprensibili e annullabili; un'operazione bulk completata dovrebbe costituire una singola azione di cronologia.

## 3. Responsive e fedeltà

Collegamenti: [#16](https://github.com/AR-ITdev/htmlStudio/issues/16) e [#17](https://github.com/AR-ITdev/htmlStudio/issues/17).

- Prevedere righe, colonne e contenitori adattabili, con indicazione visibile della destinazione durante lo spostamento e della modifica applicata globalmente o alla sola vista corrente.
- Progettare valori ereditati tra breakpoint, indicatore delle eccezioni e comando per ripristinare l'eredità. Regole, breakpoint e proprietà modificabili per dispositivo non sono ancora decisi.
- Prevedere anteprime desktop, tablet e telefono più una larghezza regolabile. Verificare anche larghezze intermedie e testi lunghi: nessun contenuto o controllo essenziale deve risultare tagliato o richiedere scorrimento orizzontale involontario.
- Esempio desiderato: due colonne su desktop diventano una colonna su telefono; una modifica esplicitamente limitata al telefono non altera la vista desktop.
- Il riordino visuale non deve produrre un ordine di lettura o di focus incoerente. Un contenuto nascosto nel sito non deve restare accidentalmente raggiungibile da tastiera o lettore di schermo.
- Canvas ed export devono usare regole coerenti; le verifiche confrontano **i file esportati**, non solo una simulazione interna. L'anteprima isolata continua a comunicare che navigazione e script importati non sono attivi.

## 4. Contenuti, stile e risorse

- Modifica diretta del testo; controlli contestuali per tipografia, colori, allineamento e spaziatura. Stili di pagina condivisi ed eccezioni individuali devono essere distinguibili.
- Link verso sezioni, URL, email e telefono con validazione e messaggi comprensibili; la verifica nell'editor non deve aggirare l'isolamento dell'anteprima.
- Le immagini locali devono poter essere selezionate, sostituite, ritagliate e posizionate; il testo alternativo va gestito per ciascun uso, inclusa la scelta esplicita di immagine decorativa.
- Valutare strumenti di ottimizzazione e avvisi sul peso delle immagini e del sito, senza modificare silenziosamente gli originali o usare servizi esterni. Soglie e formati di output restano da definire. Rif.: [#12](https://github.com/AR-ITdev/htmlStudio/issues/12).
- Consentire la personalizzazione di intestazione, piè di pagina e marchio. Definire nel progetto quali elementi sono condivisi e quando una modifica si riflette su più punti.
- Template e componenti pronti devono essere composti da elementi modificabili singolarmente; nessun contenuto dimostrativo deve essere presentato come contenuto definitivo. Rif.: [#13](https://github.com/AR-ITdev/htmlStudio/issues/13).

## 5. Salvataggio, ripresa ed export

Collegamenti: [#10](https://github.com/AR-ITdev/htmlStudio/issues/10), [#14](https://github.com/AR-ITdev/htmlStudio/issues/14) e [#17](https://github.com/AR-ITdev/htmlStudio/issues/17).

- Distinguere chiaramente **Salva progetto modificabile** (`.hstudio`) ed **Esporta sito** (file statici o ZIP). L'export non deve essere presentato come un file riapribile nel visual editor con tutta la struttura originale.
- Mostrare lo stato delle modifiche rispetto all'ultimo salvataggio del progetto, non solo rispetto all'ultimo export. Avvisare prima di uscire o sostituire lavoro non salvato; consentire all'utente di annullare l'operazione.
- Salvataggio e riapertura devono conservare gerarchia, identificativi, contenuti, risorse, stili e valori responsive senza perdita. Validare interamente il progetto in ingresso prima di sostituire lo stato attuale; errori, versioni incompatibili o file corrotti devono essere spiegati.
- L'interfaccia deve descrivere con precisione il risultato consentito dal browser: un download avviato non è prova che il file sia stato conservato correttamente sul computer. Nome, destinazione e possibile sostituzione di file seguono le capacità e le conferme del browser.
- Prima dell'export proporre verifiche azionabili su contenuti provvisori, link, titoli, testi alternativi, contrasto, risorse mancanti e problemi responsive. Indicare il limite dei controlli automatici: non certificano accessibilità, SEO o conformità normativa. Le segnalazioni restano non bloccanti.
- Offrire istruzioni comprensibili su contenuto e utilizzo dello ZIP. L'app non deve suggerire che l'export abbia pubblicato il sito.

## 6. Accessibilità e comprensibilità dell'editor

- Toolbar e icone hanno nomi accessibili, suggerimenti comprensibili e stato visibile; le azioni principali non dipendono solo da colore, hover, trascinamento o menu contestuale.
- Selezione, modifica e riordino hanno percorsi utilizzabili da tastiera e indicazione del focus. Menu, dialoghi, avvisi e cambi di selezione devono essere percepibili anche con tecnologie assistive.
- Prevedere interazioni touch con controlli sufficientemente utilizzabili e senza affidarsi all'hover. La compatibilità dell'**editor** su touch è distinta dalla responsività del **sito esportato**: dispositivi supportati e limiti vanno definiti e verificati.
- Usare termini orientati al risultato, chiarire cosa interessa il singolo elemento o tutti gli elementi selezionati e confermare la destinazione delle modifiche per dispositivo.

## 7. Pubblicazione e funzioni esterne

Proposta per il secondo passo: una guida generale all'uso dei file esportati, senza distribuzione automatica, servizi esterni o account. Hosting, dominio, pubblicazione integrata e moduli che inviano dati sono fuori da questa proposta e richiedono decisioni separate. Un modulo esportato non va mai presentato come operativo se non è stato configurato un servizio che riceve i messaggi.

## 8. Verifica proposta prima di dichiarare la fase completa

1. **Percorso end-to-end:** creare una pagina, inserire due elementi dello stesso tipo, modificarne uno, applicare una proprietà comune, annullare e ripristinare, salvare `.hstudio`, riaprirlo e verificare contenuti, risorse e responsive.
2. **Export reale:** aprire i file esportati con risorse locali e controllare il risultato rispetto alla preview per temi, layout, testi lunghi e diverse larghezze. Larghezze iniziali proposte: 320, 375, 768, 1024 e 1440 px, più almeno una larghezza intermedia.
3. **Input alternativi:** ripetere selezione, modifica, riordino e correzione di un avviso con tastiera; verificare i dispositivi touch inclusi nel supporto scelto.
4. **Robustezza:** testare file corrotti o incompatibili, risorse mancanti, limiti di dimensione e annullamento di apertura/sostituzione, verificando che il lavoro corrente rimanga intatto.
5. **Browser e dispositivi:** coprire i browser supportati e registrare prove su Safari reale e touch; WebKit automatizzato non equivale a Safari reale.
6. **Usabilità:** proporre sessioni osservate con almeno cinque persone del pubblico previsto, senza aiuto durante i compiti principali. Registrare successi, errori e punti di blocco; la soglia di accettazione e la disponibilità dei partecipanti sono da concordare. I risultati non sostituiscono le verifiche tecniche e di accessibilità.

## 9. Decisioni ancora aperte

- Ambito preciso dei componenti, raggruppamento e sovrapposizione iniziali; comportamento del blocco e della visibilità.
- Breakpoint, ereditarietà, proprietà modificabili per dispositivo e conflitti tra ordine visuale e ordine di lettura.
- Dispositivi su cui l'editor deve supportare touch, rispetto ai dispositivi su cui deve funzionare il sito esportato.
- Soglie e modalità di ottimizzazione delle risorse; disponibilità e licenza dei font.
- Modalità di pubblicazione eventuale e integrazioni per l'invio di moduli: decisioni separate dal percorso locale approvato.
- Partecipanti, metriche e soglia di completamento delle prove di usabilità.
