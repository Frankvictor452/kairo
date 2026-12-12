# Phase 2B live validation

The [preflight](https://github.com/Frankvictor452/kairo/actions/runs/49024063528) and [live run](https://github.com/Frankvictor452/kairo/actions/runs/49024205449) passed at commit `eadbf6502cecc9d4aa0030a30507054a0eaa0998`. The runner checked Ethereum Sepolia chain 11155111, the frontend ABI, deployment receipt, distinct player signer, protocol ID 10001 and the exact deployed [engine](https://sepolia.etherscan.io/address/0xa11A479F973DDd1CadDfEdE90DD3333Ba00995AE#code) runtime against the Sepolia build and recorded hash.

## Receipts

Each transaction returned status 1 after two confirmations. The links contain the complete transaction hashes.

| Operation                                                                                                       |  Gas used | Maximum reserved wei | Actual fee wei |
| --------------------------------------------------------------------------------------------------------------- | --------: | -------------------: | -------------: |
| [register](https://sepolia.etherscan.io/tx/0xe0039c3954b31aea42677c0dcb517166c61dacee9a058cd3b429e95448ee52d0)  | 1,977,214 |           62,215,088 |     25,703,782 |
| [startRun](https://sepolia.etherscan.io/tx/0xa2025b0feaa908c8125163757b0ad07a2f73e377c145debc084ea285c5bb53f2)  | 1,350,739 |           39,243,648 |     16,208,868 |
| [crossTrap](https://sepolia.etherscan.io/tx/0x33724abcd1dddb055ebf5b87063b26a51b4e7808e36c3f92586c44e2cc1edb60) |   842,976 |           22,462,022 |     10,115,712 |
| Total                                                                                                           | 4,170,929 |          123,920,758 |     52,028,362 |

The wallet started at 0.05 Sepolia ETH and held 0.049999999947971638 at the final receipt block. Actual cost was 0.000000000052028362 ETH under the 0.001 ETH cumulative limit.

## Evidence and limits

- The official Node Relayer SDK 0.4.1 initialized, encrypted a private path selection and obtained a proof. The existing contract accepted the input. The SDK is deprecated but worked for this flow.
- All three receipts contained Zama executor events attributed to the engine. The crossing's FheSub output matched the persisted health handle. These are on-chain operation records. The Zama coprocessor performs the encrypted computation off-chain.
- Authorized EIP-712 user decryption returned health within the expected range. No decrypted score or path is published. The unrelated signer attempted the same handle and received the specific SDK ACL denial. The SDK can reject before contacting the relayer, so this does not establish a separate server-side rejection.
- On-chain ACL reads showed persistent engine permission for the relic, trap and weakness handles. Neither tested wallet had direct permission and none of the three handles was public. Health was private to the engine and player among the accounts checked. These checks do not rule out inference from intended feedback or metadata.
- The player reached Guardian at nonce 2. No further transactions were authorized. Guardian resolution, scanner feedback, collection, extraction and permanent progression remain untested live. Local mock tests are separate. No redeployment occurred.
