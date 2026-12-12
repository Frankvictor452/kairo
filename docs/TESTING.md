# Verification

Run from the root on Node 24 after npm ci.

| Command              | Scope                                            |
| -------------------- | ------------------------------------------------ |
| npm run format:check | Prettier for supported source and docs           |
| npm run lint         | ESLint for app and contract TypeScript           |
| npm run typecheck    | Both strict TypeScript projects                  |
| npm test             | Node catalog tests and local Hardhat smoke tests |
| npm run build        | Solidity compilation and Next production build   |

Use npm run format to apply formatting. Review Solidity manually for formatting and security. On a restricted Linux host set XDG_CONFIG_HOME, XDG_CACHE_HOME and XDG_DATA_HOME to separate writable private directories for Hardhat. A fresh compiler cache needs network access.

## Release checks

- Load the title offline after local startup, resize between portrait and landscape, and verify fonts, safe areas and contrast. Test actual iOS Safari and Android Chrome before accepting gameplay.
- Add synthetic property tests for reachability, failure and extraction invariants. Try repeated pickup, out-of-order commands, resume after disconnect and multiple tabs.
- Label local plugin execution as mock. Test all access grants and negative cases locally. Then repeat using two separate Sepolia accounts and the real relayer. Confirm intended user decryption and denied source-handle access. Record sanitized transaction links, versions and latency.
- Inspect public traffic and rendered assets for hidden fields. Compare observable activity between different secret outcomes. Rehearse rejection, RPC outage, reorg and timeout without duplicate rewards.
