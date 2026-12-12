# Confidential Relic Engine

The Solidity implementation lives in chain/contracts/ConfidentialRelicEngine.sol. It uses the official FHEVM library. See [Phase 2B](PHASE_2B.md) and [Phase 2C](PHASE_2C.md) for the live Sepolia receipts and precise scope of validation.

## State and permissions

| Value                                      | Representation              | Persistent access             |
| ------------------------------------------ | --------------------------- | ----------------------------- |
| Relic, trapped path, guardian rune         | Three bounded euint8 values | Engine only                   |
| Attempt eligibility                        | ebool                       | Engine only                   |
| Health and latest signal                   | euint8                      | Engine and originating wallet |
| Experience, recovered count and next level | euint16                     | Engine and originating wallet |
| Provisional inventory                      | ebool                       | Engine and originating wallet |
| Registration, room, attempts and sequence  | Public metadata             | Anyone observing the chain    |

Wallet registration initializes a private profile. The address and the fact of registration are public. Each wallet has one tutorial inventory slot. Its permanent recovery count also represents ownership of relic 1. The level limit is 500. Only tutorial progression from 1 to 2 is implemented. Future levels need bounded encrypted ownership pages and cost review before expansion.

The engine calls FHE.allowThis on every persisted ciphertext. Only report fields receive FHE.allow for msg.sender. Registration derives zero from a fresh random ciphertext to avoid identical initial handles across accounts. No user receives source-handle permissions, public decryption or an arbitrary handle authorization function. The zero signal handle before a scan means unavailable. Never request decryption of that sentinel.

## Action protocol

Read status as the wallet. Send its current nonce with each step. For crossTrap, faceGuardian and collect, encrypt a fresh 8-bit choice for the engine address, chain and wallet. Submit the handle and nonempty proof. FHE.fromExternal verifies the input. Consumed handles cannot be reused, including across actions. Proofs authorize encrypted input, while the wallet transaction binds the operation and sequence. Use distinct handles even if a proof covers multiple inputs.

Public room and sequence failures revert. Invalid encrypted choices follow the ordinary transition and disqualify the attempt or miss the relic. No secret controls an EVM branch, event, revert, array index or transaction count. Read report after finality and use scoped, expiring SDK user decryption for authorized outputs. Do not cache plaintext results in shared state. No browser adapter ships here.

## Tutorial computation

On the first start only, FHE.randEuint8 samples the shrine from eight possibilities and both hazards independently from four. These power-of-two ranges cover the complete geometry. The layout is fixed for the wallet across all three attempts. An already rewarded player can still send the same public itinerary, but encrypted eligibility disables further progress.

The two probes calculate max(slot, anchor) minus min(slot, anchor) without unsigned underflow. Subtract the distance capped at three from three, then select zero if ineligible. Only the resulting band is shared. A player can deduce the correct shrine by combining clues. A successful guess or damage observation also reveals information about a choice. This is intentional puzzle disclosure. No coordinate or weakness is returned directly. Old authorized handles remain readable and deleting the current reference cannot revoke knowledge.

Extraction requires provisional cargo and no previous recovery. Conditional selects update all three progression fields together. Replaying a completed itinerary cannot pay twice. Scores are bounded by 100 and damage by two. No transferable token or financial reward exists.

## References checked

- Zama Solidity v0.11 [randomness](https://docs.zama.org/protocol/solidity-guides/v0.11/smart-contract/operations/random.md), [operations](https://docs.zama.org/protocol/solidity-guides/v0.11/smart-contract/operations.md), [conditional selection](https://docs.zama.org/protocol/solidity-guides/v0.11/smart-contract/logics/conditions.md) and [ACL](https://docs.zama.org/protocol/solidity-guides/v0.11/smart-contract/acl.md)
- [Official Hardhat example](https://github.com/zama-ai/fhevm-hardhat-template) and the installed plugin 0.4.2 types and README
- [Sepolia addresses](https://docs.zama.org/protocol/solidity-guides/v0.11/smart-contract/configure/contract_addresses.md) and installed @fhevm/solidity 0.11.1 ZamaConfig.sol
