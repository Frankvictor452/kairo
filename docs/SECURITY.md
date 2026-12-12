# Security review

Treat the frontend, RPC, relayer responses and all external inputs as untrusted. Validate chain ID, deployed bytecode, target address and ABI before requesting signatures. Show scope and expiry. Never request seed phrases or private keys. Never persist authorization material in browser storage.

- Reject stale nonces, replayed proofs, invalid ownership, expired sessions and duplicate extractions. Test malicious direct contract calls with no UI.
- Limit repeated guesses and resets. A wallet is not proof of unique identity. Do not reuse shared secret layouts across accounts.
- Compare observable traces for success and failure. Inspect logs, analytics, source maps, network requests, cache keys, scene graphs and error reporting. Exclude confidential material even in development.
- Check access after every handle replacement. Test an unrelated account, former account, wrong chain and unauthorized contract. Never rely on Solidity private visibility for secrecy.
- Keep private RPC URLs in protected process settings. Public Next variables are bundled. Ignore local environment files, review staged diffs and revoke exposed credentials immediately.

Before deployment, review npm advisories, compiler settings, protocol support and dependency licenses. Resolve or document risk acceptance for every high finding. On suspected disclosure halt affected runs, preserve sanitized evidence, rotate exposed credentials and invalidate compromised layouts. Previous disclosures cannot be undone.
