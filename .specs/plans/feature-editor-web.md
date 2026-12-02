# Feature: Editor visuale web

## Obiettivo

Realizzare l'esperienza guidata per creare una landing page statica senza programmare, con anteprima responsive aggiornata durante le modifiche.

## Dipendenze

Definizione delle funzionalità dell'editor approvata.

## Stack

React, Next.js e Tailwind CSS, coerenti con ADR-001.

## Output atteso

Applicazione web con selezione del punto di partenza, definizione delle sezioni, modifica dei contenuti e dello stile e anteprima isolata, senza inviare i contenuti del progetto a servizi esterni.

## Status

[x] Completata

Completata il: 2026-12-01

Note: Implementate in `web/` le route `/` e `/studio`, l'editor guidato e l'anteprima isolata. Importazione ed esportazione sono fuori ambito per questa feature e sono state implementate separatamente nella feature #5 (PR #6, ancora aperto).

## Issue

[#3 — Implementare l'editor web guidato](https://github.com/AR-ITdev/htmlStudio/issues/3)
