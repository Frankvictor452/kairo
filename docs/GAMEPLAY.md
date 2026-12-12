# Gameplay specification

Start at the village edge. Follow a visible landmark into a maze, read environmental clues, solve a route puzzle, evade or confront a guardian, search a candidate shrine and carry the relic back to safety. A pickup remains provisional until extraction. A failed run forfeits its cargo and leaves earlier recoveries intact.

## Tutorial proposal

One courtyard, two routes and a clearly marked return gate. Teach dragging to move and tapping a contextual action. A carving teaches the clue language. A safe detour lets the player evade the first guardian. A missed search consumes an attempt and gives actionable feedback. Guarantee a solvable path for every allowed hidden layout. Test that the attempt budget always permits deduction.

## Authority and latency

Animate locomotion and camera locally. Model consequential movement as discrete room transitions. Validate adjacency, puzzle prerequisites, encounter resolution and extraction on chain. Free motion within a room grants no rewards. Batch bounded actions where feasible and measure cost before adding rooms.

Keep one action pending per run. Show waiting, rejected, reverted, expired and confirmed states distinctly. On reconnect or account change discard transient state and reconcile against chain state before retrying. Never infer pickup from transaction inclusion alone. Pause input on portrait, tab blur and wallet dialogs. A local pause cannot stop a chain deadline.
