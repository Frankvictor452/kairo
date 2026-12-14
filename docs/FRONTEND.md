# Tutorial contract integration

Sunken Pass is the first browser tutorial. The eight published transactions used the Node runner. The browser wallet path needs independent end-to-end verification.

## Playing and reconnecting

Use landscape orientation. Walk with the left stick, WASD or arrows. Approach a gold marker, then tap the action or press E. F also opens a scanner. Select the trail, rune and final shrine yourself. The question mark shows clue distances. Escape or II pauses local movement. Wallet approvals and pending transactions continue independently. The final gate lets you return empty after a miss. Only a confirmed recovery adds to the permanent count.

Practice uses a fixed, public exercise and resets at the main menu or reload. It has no signer, encryption, transaction simulation or saved progress. Live mode uses the active Wagmi connector. After a reload the game attempts to restore the previous connector. Select Continue adventure to read confirmed progress again. The adapter reads confirmed status, waits on any saved transaction hash and requests a new private read signature when needed. It stores a public West block number and can locate it from historical nonces with an archive RPC. Decrypted values stay in tab memory. Reload on wallet or network changes clears the session.

Every submission checks room and nonce again, estimates gas with a 20% margin and checks balance. Review fees in your wallet. There is no runner spending authorization or automatic signing in this UI. A dropped transaction, an interrupted broadcast before a hash was returned, or a wallet replacement may need manual wallet history review. Do not sign again until reconciled. Use one tab. Private read failures block further writes until refreshed. A signature covers this contract for one day. Use a trusted browser and wallet.
Use [Phase 2B](PHASE_2B.md) and [Phase 2C](PHASE_2C.md) for the actual test coverage and timing.

## Identity and startup

Import the ABI and deployment record from `apps/web/src/chain/ConfidentialRelicEngine.abi.json` and `apps/web/src/chain/sepolia.json`. The pinned engine is [0xa11A479F973DDd1CadDfEdE90DD3333Ba00995AE](https://sepolia.etherscan.io/address/0xa11A479F973DDd1CadDfEdE90DD3333Ba00995AE#code). Use Wagmi for wallet connection and Viem for calls and receipts. Do not bundle Hardhat, the Node SDK, private keys or a server API token. Check chain 11155111, the deployed address, the Keccak-256 of eth_getCode against runtimeHash, confidentialProtocolId() = 10001 and LEVEL_LIMIT() = 500 before enabling writes.

Call both views with the connected address as the account. A default eth_call sender can silently return an empty profile.

- `status() → (uint64 nonce, uint8 runs, uint8 room)`. The runs field counts attempts, including the current one. MAX_RUNS() returns 3. The room is the next permitted interaction, not proof of a win.
- `report() → (bytes32 health, bytes32 experience, bytes32 recovered, bytes32 nextLevel, bytes32 signal, bytes32 carrying)`. These are handles for euint8, euint16, euint16, euint16, euint8 and ebool respectively. A zero handle is unavailable. An authorized decrypted zero is meaningful.

## Call sequence

Use n from status immediately before submission. The example nonce column is for the uninterrupted first run. Never hardcode those values for another run. The room enum is encoded as uint8. All writes are zero-value.

| From → to                  | ABI signature                      | First n | Inputs and confirmation                                                                                                                                                       |
| -------------------------- | ---------------------------------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unregistered 0 → Village 1 | register()                         | —       | Call only for room 0. Check the initial profile. Registration leaves n at 0.                                                                                                  |
| Village 1 → Crossing 2     | startRun(uint64)                   | 0       | Check runs < 3, recovered = 0 and nextLevel = 1 before starting. Never use this to reconnect. A new attempt retains the original encrypted layout.                            |
| Crossing 2 → Guardian 3    | crossTrap(uint64,bytes32,bytes)    | 1       | Encrypt a marked path 0–3. Decrypt personal health after confirmation.                                                                                                        |
| Guardian 3 → West 4        | faceGuardian(uint64,bytes32,bytes) | 2       | Encrypt a rune 0–3. Health stays unchanged on success or drops by one on evasion. Never query the weakness.                                                                   |
| West 4 → East 5            | moveAndScan(uint64,uint8)          | 3       | Pass public destination 5. Read and decrypt the West signal before leaving East.                                                                                              |
| East 5 → Vault 6           | moveAndScan(uint64,uint8)          | 4       | Pass public destination 6. Read and decrypt the East signal. Require one unique solution.                                                                                     |
| Vault 6 → Exit 7           | collect(uint64,bytes32,bytes)      | 5       | Encrypt the selected shrine 0–7. Check carrying and recovered. Provisional cargo is not a banked reward.                                                                      |
| Exit 7 → Village 1         | extract(uint64)                    | 6       | Require confirmed cargo for a successful recovery. Read the final profile. Success clears cargo, records one relic, advances nextLevel to 2 and sets XP to 97 + remaining HP. |

There is no separate movement, inventory-transfer or claim transaction. Recovered count 1 represents permanent tutorial relic ownership. Level 2 content is unavailable. Do not prompt for another attempt after success. A missed pickup cannot be retried at Exit. Returning to Village after a miss would require extraction with no reward and separate user consent.

## Encryption and disclosure

1. In a client-only module load the official web SDK. With the pinned 0.4.1 API, initialize WASM using initSDK() and createInstance with SepoliaConfig and the verified Sepolia RPC URL. The Node runner is the live reference. The web package needs independent testing and the pinned SDK is deprecated.
2. For every private action use a fresh `sdk.createEncryptedInput(engine, account).add8(choice).encrypt()`. Pass n, handles[0] as externalEuint8 (ABI bytes32) and inputProof (ABI bytes). Convert byte arrays to 0x-prefixed hex with Viem toHex. Never serialize plaintext choices into calldata, URLs, logs or analytics. Reject out-of-range choices locally. Valid proofs alone do not imply legal gameplay.
3. Use sdk.generateKeypair() in volatile memory. Create a scoped request with sdk.createEIP712(publicKey, [engine], startTimestamp, 1). Use Unix seconds, allow a small clock skew and request one day. Verify the SDK's gateway domain and verifying contract. For SDK 0.4.1 verify domain name Decryption, version 1, host chain 11155111 and verifying contract 0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478. The gateway ID 10901 is separate. Do not switch the wallet to the gateway. Sign only the returned UserDecryptRequestVerification message and its domain. This signature costs no gas.
4. Call sdk.userDecrypt(pairs, privateKey, publicKey, signature, [engine], account, startTimestamp, 1). Here privateKey is the ephemeral SDK key. Wallet keys stay inside the wallet. Build pairs only from required report fields as { handle, contractAddress: engine }. Read results by handle. Unsigned integers are bigint and carrying is boolean. Never request public decryption, source handles or another player's data.
5. Reuse authorization only within its account, deployment and expiry scope. Clear ephemeral keys, clues and plaintext on account or chain change. Keep only public UI state in Zustand. Treat previously disclosed results as permanently known to the recipient. Before requesting a handle, verify the wallet’s persistent ACL grant and reject public outputs. Display decrypted results only in the active private session.

## Scanner puzzle

Signals are Cold 0 at distance ≥3, Warm 1 at distance 2, Hot 2 at distance 1 and Detected 3 at distance 0. For each public candidate i from 0 to 7 compare max(0, 3 − abs(i − anchor)) with the corresponding decrypted band at West anchor 2 and East anchor 5. Intersect the matches. The user can deduce the shrine from both clues. Keep the pair and the inferred choice private. Never guess if the intersection is empty or ambiguous.

Only the latest handle is in report. Keep a confirmed West transaction hash for recovery. If a reload loses the first clue, use an archive provider to read report as the same wallet at the West receipt block and decrypt its signal again. Verify the canonical block and post-state first. A later update in the same block can replace that result. Fail closed when recovery is unavailable.

## Confirmation, recovery and mobile behavior

- Serialize actions. Distinguish the uint64 gameplay nonce from the wallet transaction nonce. After each accepted post-registration call require n + 1, correct room and expected run count. Invalid encrypted actions can consume a step. Do not infer success from inclusion.
- Estimate gas and refresh EIP-1559 fees per call. Automated validation runners must reserve the rounded-up 120% gas limit times maxFeePerGas against their session ceiling before signing. Keep the reservation for unresolved transactions. The cap used for Phase 2C does not authorize future spending.
- Show wallet pending, broadcast, confirming, decrypting and settled states. Wait for a successful receipt and at least two confirmations. Check status and handles at the confirmed block. Reconcile replaced transactions and reorgs by hash, canonical receipt and state. A timeout or failed decryption is never permission to resubmit a write.
- WrongStep means refetch room and nonce. InvalidInput requires a fresh proof after confirming no state change. RunLimit blocks further starts. Stop on wrong chain, unsupported deployment or unexpected bytecode. On expired authorization renew only the decryption signature. Investigate ACL denials without falling back to public decryption.
- Test physical iOS Safari, Android Chrome and wallet webviews. Check WASM loading, memory, worker support, CSP, CORS and cross-origin isolation for threaded builds. Test wallet deep links and reconnection with those headers. Pause input in portrait or on backgrounding, preserve the pending transaction reference and refresh state on return. Keep animation independent of network waits. Runner timings are not mobile frame or signature latency.

## Measured wait times

[Live receipts and timing definitions](PHASE_2C.md) cover one Node run. Use separate pending states for these intervals. Keep the first signal available until the second reading has been decrypted. Never use fixed delays to advance a room.

| Action     | Encryption and proof (s) | Two confirmations (s) | Authorized read (s) |
| ---------- | -----------------------: | --------------------: | ------------------: |
| Guardian   |                    8.667 |                24.669 |               2.886 |
| West       |                        — |                32.732 |               2.929 |
| East       |                        — |                20.608 |               2.423 |
| Collection |                    8.530 |                20.630 |               2.554 |
| Extraction |                        — |                24.611 |               3.173 |

Initial profile decryption took 3.173 s in this session. Phase 2B did not instrument separate transaction and decryption latencies. Browser WASM startup, human approvals, device throttling and reconnect time must be measured separately.

## Wallet transport

Connect wallet opens the black-and-gold selector. Browser wallet retains injected EIP-1193 support. WalletConnect loads Universal Provider on demand, requires the Sepolia namespace and requests personal_sign, eth_signTypedData_v4 and eth_sendTransaction. The provider is an explicit Wagmi target. Wagmi supplies the connected account immediately. The wallet provider handles account and network selection, typed signatures and transaction approval. PublicNode and dRPC supply independent Sepolia reads. Initialization allows 5.5 seconds per HTTP request and 10.5 seconds per endpoint. Network failures can advance to the second endpoint. A wrong chain, bytecode hash, protocol or level limit blocks initialization immediately. The verified endpoint provides the SDK network and subsequent read client. As with any public RPC, the provider can observe public request metadata including addresses.

The wallet can be connected while verification is pending. Retry verification retains authorization, checks the active connector and account again, then recreates the engine client. It never resends a transaction. Returning to a visible tab rechecks the account unless an operation already owns the session. A reload restores the saved connector and waits for Continue adventure before reading the profile. No chain key enters the frontend.

The remote modal renders a local QR and generates app links from the same volatile WalletConnect v2 URI. Use a wallet scanner on desktop. In a mobile browser choose MetaMask Mobile, Trust Wallet or the generic wallet handler. OS link associations and automatic return depend on wallet and browser. If the wallet stays foregrounded, return to KAIRO manually. Check the wallet for subsequent approval prompts. The earlier HTTPS MetaMask in-app browser link remains optional.

The app saves a connector preference. WalletConnect manages session material in browser storage. Avoid sharing an origin with untrusted scripts. A restored session must still authorize the required methods, account and chain. Profile decryption requires a new authorization after reload. Select the shortened account on the menu to disconnect or switch providers. Account or chain changes clear the private UI. If the browser loses an in-flight pairing, reconnect. Confirm pending writes from wallet history before retrying. Web Locks serialize same-origin writes where supported.
