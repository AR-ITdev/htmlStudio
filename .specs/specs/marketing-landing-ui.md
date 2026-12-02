# Specifica UI — landing promozionale

## Stato

Implementata per l'issue [#21 — Evolvere la landing di presentazione](https://github.com/AR-ITdev/htmlStudio/issues/21).

## Riferimento visivo

La landing riprende il linguaggio visivo di sites.ar-it senza riutilizzarne logo o asset:

- Blu principale `#163A5B`, blu scuro `#142F4C` e blu profondo `#0F2740`.
- Oro `#F2C94C` per CTA e dettagli su fondi scuri; oro scuro `#755600` per testo e icone su superfici chiare.
- Superfici `#FFFFFF`, `#F7F8FA` e `#EAF0F5`; testo secondario `#496176`; bordi `#D7E0E8`.
- Tipografia di sistema `Arial, Helvetica, sans-serif`, senza font remoti.
- Componenti essenziali, angoli contenuti, ombre leggere e gerarchia basata su dimensione e contrasto.

## Gerarchia della pagina

1. Header con identità e navigazione.
2. Hero con promessa del prodotto, CTA e anteprima dimostrativa.
3. Fascia sintetica delle caratteristiche.
4. Spiegazione in tre passaggi.
5. Sezione sulle funzionalità visuali.
6. Sezione sul trattamento locale dei file.
7. CTA conclusiva e footer.

## Comportamento responsive

- Sopra 900 px, hero e sezione funzionalità usano due colonne.
- Sotto 900 px, il contenuto si impila e mantiene spaziature leggibili.
- Sotto 620 px, la navigazione resta visibile su una riga dedicata, le schede si impilano e CTA e anteprima restano entro la viewport.
- Non sono introdotti contenuti o destinazioni diversi per dispositivo.

## Accessibilità e contenuti

- I testi primari e secondari mantengono contrasto elevato; le coppie principali oro scuro/superficie chiara e oro/fondo blu superano 4.5:1.
- Il focus visibile e il comportamento `prefers-reduced-motion` esistenti sono mantenuti.
- Copia, link, sezioni e avvisi sullo stato dimostrativo restano invariati.
- Non vengono aggiunti loghi, immagini, font esterni, logica del configuratore o funzioni di import/export.
