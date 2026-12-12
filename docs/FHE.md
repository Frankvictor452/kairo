# Confidential gameplay design

This is a protocol proposal. KairoBase inherits ZamaEthereumConfig only. No encrypted action exists yet.

## Trust boundary

Assume every player controls their client and reads storage, calldata, events and network traffic. Public information includes account, transaction timing, gas, contract version, ciphertext handles and public geometry. Keep level progress private by using a common action interface, opaque run IDs and content downloads that do not encode unlocked status. Public assets may be inspected by anyone.

| Value                                          | Proposed representation              | Allowed recipients                   |
| ---------------------------------------------- | ------------------------------------ | ------------------------------------ |
| Relic slot, trap pattern, guardian weakness    | euint16 per run                      | Contract only                        |
| Room, attempts, cargo, health, statistics      | encrypted bounded integers or flags  | Contract only                        |
| Inventory and completed levels                 | encrypted flags in fixed-size pages  | Contract only                        |
| Current clue, action receipt, personal summary | separate minimized encrypted outputs | Contract and originating player only |

## Proposed execution

1. Bind each run to sender, rules revision and monotonically increasing nonce. Prevent parallel rerolls. Generate hidden choices inside the contract using FHE.randEuint16 with a power-of-two upper bound, for example eight valid slots. Never use block data, frontend seeds or plaintext generation. Restrict templates to valid combinations.
2. Encrypt sensitive action arguments with the official SDK for the chain, contract and caller. Verify external inputs using FHE.fromExternal and the supplied proof. Check sender, run and sequence separately. A valid proof does not establish legal gameplay.
3. Combine encrypted range, adjacency, budget, puzzle and encounter checks with FHE.and and FHE.eq. Use FHE.select for updates, including no-op outcomes. Never branch, index arrays, emit different events or vary call counts on secret values. Charge bounded attempts for guesses. Clamp arithmetic before wraparound.
4. Grant FHE.allowThis to every persisted result after each update. Never grant player access to source handles. Derive fresh, narrow output handles and grant FHE.allow only to the run owner. No public decryption. Use scoped, expiring wallet authorization for SDK user decryption. Render only intentional feedback transiently. Treat disclosed information as permanently known.
5. Require valid cargo, exit, eligibility and unused recovery in one atomic encrypted update. Clear carried state and advance progression once. Keep the same public receipt shape on failure. Reconcile after finality.

Avoid a public level index leaking progression. Benchmark fixed-work page selection and updates against Sepolia limits before expanding the catalog. Do not promise 500-level on-chain throughput. Test inference from repeated queries, cross-run correlation and timing. Stop integration if the SDK, ACL or chain configuration cannot be verified.
