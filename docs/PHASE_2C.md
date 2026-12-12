# Phase 2C — First confidential tutorial recovery

The original player completed tutorial run 1 on [Ethereum Sepolia](https://sepolia.etherscan.io/address/0xa11A479F973DDd1CadDfEdE90DD3333Ba00995AE#code). Extraction banked one relic, cleared provisional cargo, advanced nextLevel to 2 and awarded the expected XP. No second run, registration or deployment occurred.

## Evidence

- [Merged execution revision](https://github.com/Frankvictor452/kairo/tree/4111dd41bdb19ec336ab2420373a9e1fd6ee562c) on chain 11155111, Zama protocol 10001
- [Non-broadcast preflight](https://github.com/Frankvictor452/kairo/actions/runs/49026918042) matched the signer to the Phase 2B trap receipt, checked the deployment, ABI and runtime hash, and verified the initial profile at Guardian, nonce 2. The player had no cargo, zero recovered relics, nextLevel 1 and zero XP.
- [Live recovery job](https://github.com/Frankvictor452/kairo/actions/runs/49027029222/job/150801876946) repeated the checks. Each signed hash matched its receipt. Each receipt returned status 1 after two confirmations and included a Zama executor event attributed to the engine.

| Gameplay nonce | Transaction                                                                                                    |    Block |  Gas used |  Fee (wei) | Reserved (wei) | Confirm (s) | Decrypt (s) |
| -------------: | -------------------------------------------------------------------------------------------------------------- | -------: | --------: | ---------: | -------------: | ----------: | ----------: |
|              2 | [Guardian](https://sepolia.etherscan.io/tx/0xd70ecf545065eb4658a54abd0b3828e747e81b25ea5b0538d0933470c49ef95d) | 12324740 |   843,016 | 12,645,240 |     30,631,470 |      24.669 |       2.886 |
|              3 | [West](https://sepolia.etherscan.io/tx/0xb78ba092aeb9357bf9105ae6e8fc90a47e18395a1c93ef4ea8227e84abf81479)     | 12324742 |   536,682 |  6,976,866 |     16,913,676 |      32.732 |       2.929 |
|              4 | [East](https://sepolia.etherscan.io/tx/0xb6783062893576bac40271a52985a8d6a8822da9441e7feb2b3e80d687cd3f9c)     | 12324744 |   438,822 |  6,143,508 |     13,836,212 |      20.608 |       2.423 |
|              5 | [Collect](https://sepolia.etherscan.io/tx/0xa5bebb7a36e3e96bcd6d1ed3d732573f02b9de10b93495576dc044e841521a5b)  | 12324747 |   656,840 |  9,195,760 |     20,692,594 |      20.630 |       2.554 |
|              6 | [Extract](https://sepolia.etherscan.io/tx/0x8ceed647e01aa1798f03b6e4c1c1492cf75c63408b1668f4666d387db1704bb5)  | 12324749 | 1,216,160 | 15,810,080 |     35,337,000 |      24.611 |       3.173 |
|                | Total                                                                                                          |          | 3,691,520 | 50,771,454 |    117,410,952 |     123.250 |      13.965 |

Balance moved from 0.049999999947971638 to 0.049999999897200184 Sepolia ETH at block 12324749. The difference matches the 0.000000000050771454 ETH receipt total. The guard reserved gas estimates rounded up to 120% times each refreshed EIP-1559 max fee before signing. The worst-case sum of 117,410,952 wei stayed below the 1,000,000,000,000,000 wei cap. No unused reserve was recycled.

## Outcome checks

1. Guardian accepted the encrypted rune and advanced to West, nonce 3. Owner-decrypted health stayed within the two allowed transitions. No match indicator, health delta or rune was recorded.
2. The two moves reached East and Vault at nonces 4 and 5. Each decrypted band was valid. Their intersection gave exactly one candidate. The script encrypted that choice without reading layout storage.
3. At Exit, nonce 6, carrying was true and recovered remained zero. Only then did the runner authorize the extraction step.
4. Village, nonce 7, run 1 was confirmed. The owner's five-field profile showed unchanged post-guardian health, empty cargo, one recovered relic, nextLevel 2 and XP equal to 97 plus current health. The unlock does not implement a second level or mint a token.
5. A read-only replay of extract(6) returned the WrongStep() selector. No sixth transaction was submitted. A separate local mock test covers duplicate reward prevention across another attempt.

The public receipts prove execution. The private outcomes above are assertions checked by the authenticated runner, not plaintext data on Etherscan. For every requested output the runner verified a persistent owner ACL and no public decryption grant. Raw signals, candidate, health and hazard assignments are deliberately omitted. The [two-wallet layout ACL checks](PHASE_2B.md) were conducted in Phase 2B. Phase 2C did not repeat those checks or decrypt hidden assignments.

## Timing and limits

The Node runner measured wall time from broadcast start through receipt confirmation. Decryption times cover the SDK userDecrypt calls, excluding ACL lookups, key generation and signing. Initial profile decryption took 3.173 s. Encryption and proof preparation took 8.667 s for guardian and 8.530 s for collection. Timings are one sample per step. They exclude human wallet interactions and do not represent mobile or real-time performance. See the [frontend reference](FRONTEND.md) for sequencing and recovery.

Local regression checks used the Hardhat mock independently of the live run. No browser session, additional level, failure-path transaction or new run was tested live.
