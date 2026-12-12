# Gameplay specification

Start at the village edge. Follow a visible landmark into a maze, read environmental clues, solve a route puzzle, evade or confront a guardian, search a candidate shrine and carry the relic back to safety. A pickup remains provisional until extraction. A failed run forfeits its cargo and leaves earlier recoveries intact.

## Tutorial revision 1

Each wallet registers once. Call status to resume a partially completed run. The nonce starts at zero after registration and increases on every accepted action, including encrypted misses. The public room is the next interaction point.

| From     | Call                           | Rule                                                                                                                      |
| -------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| Village  | startRun                       | Up to three attempts on the same layout. Eligible attempts start at 3 HP.                                                 |
| Crossing | crossTrap                      | Pick an encrypted path 0–3. The trapped path costs 1 HP.                                                                  |
| Guardian | faceGuardian                   | Choose an encrypted rune 0–3. Match to pass, otherwise evade for 1 HP.                                                    |
| West     | moveAndScan with destination 5 | Probe from marker 2 and move to East. Read the first signal before continuing.                                            |
| East     | moveAndScan with destination 6 | Probe from marker 5 and move to Vault. Read the second signal.                                                            |
| Vault    | collect                        | Search one of eight adjacent shrines using an encrypted choice 0–7. Only the correct eligible choice grants cargo.        |
| Exit     | extract                        | Return to Village. Bank one relic, unlock level 2 and earn 97 plus remaining HP on first success. A miss gives no reward. |

A player can always survive both hazards. Invalid paths or runes disable recovery. No backtracking, extra scans or mid-run reset is available. Each station emits one band for its distance to the hidden shrine along the row. Cold (0) means at least three spaces, Warm (1) two, Hot (2) one, Detected (3) zero. Intersect the two clues to identify one reachable shrine. All eight combinations are tested. Signal zero also masks ineligible scans.

Only the latest signal is returned. Preserve the first authorized clue transiently or recover its handle from the confirmed West transition using an archive provider. After three failed extractions the wallet is locked out of this tutorial deployment. This is a prototype limit, not a production account recovery policy.

## Authority and latency

Animate locomotion and camera locally. Model consequential movement as discrete room transitions. Validate adjacency, puzzle prerequisites, encounter resolution and extraction on chain. Free motion within a room grants no rewards. Batch bounded actions where feasible and measure cost before adding rooms.

Keep one action pending per run. Show waiting, rejected, reverted, expired and confirmed states distinctly. On reconnect or account change discard transient state and reconcile against chain state before retrying. Never infer pickup from transaction inclusion alone. Pause input on portrait, tab blur and wallet dialogs. A local pause cannot stop a chain deadline.
