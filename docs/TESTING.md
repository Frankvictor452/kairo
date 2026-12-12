# Verification

Run from the root on Node 24 after npm ci.

| Command              | Scope                                             |
| -------------------- | ------------------------------------------------- |
| npm run format:check | Prettier for supported source and docs            |
| npm run lint         | ESLint for app and contract TypeScript            |
| npm run typecheck    | Both strict TypeScript projects                   |
| npm test             | Node catalog, Hardhat smoke and mock engine tests |
| npm run build        | Solidity compilation and Next production build    |

Use npm run format to apply formatting. Review Solidity manually for formatting and security. On a restricted Linux host set XDG_CONFIG_HOME, XDG_CACHE_HOME and XDG_DATA_HOME to separate writable private directories for Hardhat. A fresh compiler cache needs network access.

## Release checks

- Load the title offline after local startup, resize between portrait and landscape, and verify fonts, safe areas and contrast. Test actual iOS Safari and Android Chrome before accepting gameplay.
- Add synthetic property tests for reachability, failure and extraction invariants. Try repeated pickup, out-of-order commands, resume after disconnect and multiple tabs.
- Label local plugin execution as mock. Test all access grants and negative cases locally. Then repeat using two separate Sepolia accounts and the real relayer. Confirm intended user decryption and denied source-handle access. Record sanitized transaction links, versions and latency.
- Inspect public traffic and rendered assets for hidden fields. Compare observable activity between different secret outcomes. Rehearse rejection, RPC outage, reorg and timeout without duplicate rewards.

## Phase 2 mock demonstration

Run `npm test -w chain` on Node 24. The success path uses only owner-decrypted signals to choose a shrine. One isolated test reads local mapping slots and the plugin debugger to force known hits, misses and invalid inputs. It refuses non-mock execution. The ACL tests read the mock host directly and try user decryption with two signers. Revisit slot zero and the mock ACL address on storage or library upgrades.

The suite compares log topic sequences and HCU for pickup and extraction with opposite outcomes. It prints gas, global homomorphic compute units and peak HCU depth for the first successful loop, excluding deployment and decryption. A local sample used approximately 2.53 million mock gas, 2,625,354 total HCU and 410,000 peak depth. Ciphertext bytes can affect calldata gas.

Budget eight wallet transactions including registration, seven on retry, at most 22 per wallet. The two scanner actions combine movement and sensing. Three encrypted inputs, two scanner reads and a final profile read require SDK interaction. User decryption can require additional signatures. No public decryption callback transaction is used. Measure live confirmations, relayer latency, HCU capacity and fees separately.
