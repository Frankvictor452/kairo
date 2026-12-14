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

## Browser practice test

After the production build run `npm run start -w apps/web -- --hostname 127.0.0.1 --port 3100`. In another shell with Playwright available, run `CHROMIUM=/usr/bin/chromium node scripts/browser.mjs`. Adapt the executable path to the test machine. Playwright 1.62.1 was supplied by the development environment. Use a clean browser without injected wallets. The script writes practice screenshots to /tmp.

Chromium with SwiftShader showed the 1120×610 menu, 390×844 rotate guidance and the 740×360 landscape tutorial. It finished the public exercise using keyboard and a CDP touch gesture plus action tap, then reloaded and checked the missing-wallet message. The SDK initialized with two workers, cross-origin isolation and Sepolia configuration. See the [latest production review](PLAYTEST.md) for measurements.

No live browser wallet signature, relayer proof, on-chain action or decryption was tested. Reconnect across a live pending transaction, replacement handling, background recovery, simultaneous fingers, actual iOS/Android GPU performance and audio fidelity remain release checks.

With the same production server run `CHROMIUM=/usr/bin/chromium node scripts/readiness.mjs` for asset headers, synthetic provider rejection, switching and runtime mismatch checks. It intercepts the test origin locally. Never add real wallets or signer material to these scripts.

## Wallet selection

The Phase 7C tests cover the injected path, simulated rejections, Sepolia selection, restore without another account request, invalid runtime rejection, required remote methods, stale sessions and Viem signing request routing to a rejecting offline provider. The pairing panel was separately rendered with a synthetic, non-pairable URI in Chromium. QR decoding and launch link round trips passed at 1280×720, 740×360 and 667×375. These checks do not evaluate a live relay.

For the release gate use the production HTTPS origin with the Reown ID configured. Test Android Chrome and iOS Safari with installed MetaMask and Trust Wallet, a desktop WalletConnect scan and a browser extension. Check cancel, reject, approve, switching applications, session expiry, reload, disconnect and reconnect. Confirm the app remains cross-origin isolated, and verify a private read with an authorized player. Keep live QR codes, launch links and plaintext out of the evidence. Obtain separate approval before testing a write.

## Post-connection verification

On playkairo.vercel.app at the PR 13 baseline, holding the injected provider's eth_getCode request left the menu on Connect wallet after eth_accounts returned. With a test account interface and real read-only Sepolia responses the address appeared only after SDK startup. The physical MetaMask request that delayed the original Android session is unknown.

The browser readiness test exercises desktop and mobile transport failure, retry without a new authorization, invalid runtime rejection and reload. These are negative fixtures. For a live read-only check, verify the chain ID, runtime hash, protocol ID and level limit independently. Never accept placeholder code as a successful network check. Repeat the app switch on physical Android and check that the address appears during verification. No transaction is required.
