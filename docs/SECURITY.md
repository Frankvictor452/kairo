# Security review

Treat the frontend, RPC, relayer responses and all external inputs as untrusted. Validate chain ID, deployed bytecode, target address and ABI before requesting signatures. Show scope and expiry. Never request seed phrases or private keys. Never persist authorization material in browser storage.

- Reject stale nonces, replayed proofs, invalid ownership, expired sessions and duplicate extractions. Test malicious direct contract calls with no UI.
- Limit repeated guesses and resets. A wallet is not proof of unique identity. Do not reuse shared secret layouts across accounts.
- Compare observable traces for success and failure. Inspect logs, analytics, source maps, network requests, cache keys, scene graphs and error reporting. Exclude confidential material even in development.
- Check access after every handle replacement. Test an unrelated account, former account, wrong chain and unauthorized contract. Never rely on Solidity private visibility for secrecy.
- Keep private RPC URLs in protected process settings. Public Next variables are bundled. Ignore local environment files, review staged diffs and revoke exposed credentials immediately.

Before deployment, review npm advisories, compiler settings, protocol support and dependency licenses. Resolve or document risk acceptance for every high finding. On suspected disclosure halt affected runs, preserve sanitized evidence, rotate exposed credentials and invalidate compromised layouts. Previous disclosures cannot be undone.

## Phase 1 development dependency review

These paths belong to the Hardhat test toolchain. Keep test patterns, working directories and patches under developer control. Never run untrusted checkouts with secrets available.

- Mocha used glob 10.5.0 and minimatch 9.0.9. Malicious patterns could exhaust resources or bypass ignore rules, and cancelled searches could continue. Scoped overrides use glob 14.0.9 in the lockfile and minimatch 11.0.12.
- Mocha used diff 7.0.0. Malformed patches could cause denial of service during parsing or application. The reporter creates patches. Pin diff 8.0.3 for Mocha.
- Hardhat's Sentry dependency used cookie 0.4.2. Unsafe serialization of attacker-controlled cookie fields could alter headers. No application cookie writer uses this path. Pin cookie 0.7.2 for Sentry.
- Hardhat pulls elliptic 6.6.1 through the ethers v5 signing stack. See [GHSA-848j-6mx2-7j84](https://github.com/advisories/GHSA-848j-6mx2-7j84). No patched version is identified. Restrict this toolchain to disposable local accounts. Before live signing, verify an upstream replacement compatible with Zama or use an isolated signer.

The overrides cross upstream version ranges. Recheck Mocha discovery, watch patterns, assertion diffs, cookie parsing and Hardhat tests after lockfile changes. Remove overrides when upstream dependencies include fixes.

## Tutorial threat model

Anyone can inspect storage, transaction sender, action selectors, public destinations, nonces, counts, timing, gas, calldata sizes, host logs and ciphertext handles. No application outcome events are emitted. Sender behavior and stopping after success may reveal likely outcomes. Equal mock operator counts cannot prove live traffic indistinguishability.

Every call operates on msg.sender. Wallet ownership does not establish unique identity. A new wallet gets a different layout. A wallet can intentionally share learned clues or delegate its own authorized access. The engine never grants a wallet access to the layout. Protect RPC and signing infrastructure and wait for finality before acting on handles. No client-supplied success flag is accepted.

Review the exposed report fields and address assumptions before adding levels. Validate real ACL denials, malformed inputs, reorgs, protocol limits and relayer behavior on Sepolia. No independent contract audit has been completed.

## Browser session

Review the public chain ID, runtime digest, level limit and protocol ID checks in apps/web/src/chain/live.ts before changing providers. No wallet secrets are requested. The active Wagmi wallet authorizes each write. A local transaction hash prevents normal retries while awaiting confirmation. Browser storage is neither trusted authority nor a cross-tab mutex. An interrupted wallet handoff before the hash arrives can require manual reconciliation. Never rely on client-side geometry or the offline training answers as on-chain evidence. Test an account change during private authorization before release.

Treat pairing links and QR codes as sensitive. Never log, screenshot or persist a live URI in application state beyond pairing. The selected wallet receives the URI through its launch link. The WalletConnect SDK manages persistent session keys. Disconnect after use on shared devices and revoke the session in the wallet if remote disconnection fails. The public Reown project ID should be origin-restricted. COOP and COEP remain enabled. Pairing uses local QR rendering and direct user gestures without a cross-origin iframe.
