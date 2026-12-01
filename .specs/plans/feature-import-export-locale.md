# Feature: Importazione ed esportazione locale

## Obiettivo

Permettere di riprendere un progetto selezionando file locali e di scaricare il risultato della landing page sul computer.

## Dipendenze

Definizione delle funzionalità dell'editor approvata; editor web disponibile.

## Stack

API del browser per la selezione e il download dei file; generazione ZIP client-side con `fflate`.

## Output atteso

Importazione dei file HTML e degli eventuali CSS/JavaScript associati, elaborazione nel browser e download dei file separati e dell'archivio ZIP; il codice importato è trattato come non attendibile e l'anteprima resta isolata.

## Status

[x] Completata

## Issue

[#5 — Importazione ed esportazione locale dei progetti](https://github.com/AR-ITdev/htmlStudio/issues/5)

Note: generazione ZIP client-side con `fflate`, scelta approvata il 2026-12-01.
