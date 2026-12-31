# ARJO Diagram — Guide

Offline flowcharts for Linux. No account, no uploads.

## Build

1. Add steps: Start, Process, Decision, Input, End.
2. Rename or delete steps in the list (deleting also removes its
   connections; Undo restores both).
3. Connect steps with From/To and an optional label such as yes or no.
   Self-connections and duplicates are refused.

## Validation

The banner reports a missing Start or End, decisions with fewer than two
outgoing paths, steps that lead nowhere, and unreachable steps. Loops are
noted but allowed.

## Files

- Diagrams autosave locally (the status line says so only when the save
  actually succeeded); Undo or Ctrl+Z steps back.
- The flowchart fits every step by default. **Fit all**, zoom buttons,
  drag and scroll pan across large diagrams (up to 1000 steps).
- Step labels hold up to 160 characters and connection labels up to 80.
  Longer labels are refused with a message in the editor and on import;
  they are never silently shortened.
- **Export JSON** / **Import JSON** move diagrams (validated and capped:
  1000 steps, 3000 connections). A step with no shape imports as Process;
  an unknown shape, a connection kind, or a connection to a missing,
  duplicate, or same step is refused with a message and your current
  diagram is unchanged — nothing is silently dropped or converted.
- Loops (retry paths) draw with the decision above its branches; steps
  not connected to the Start step are placed below the main diagram.
- **Export SVG** writes a standalone image; **Copy Mermaid** copies
  flowchart text for notes and wikis.
