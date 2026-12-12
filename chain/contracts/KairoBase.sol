// SPDX-License-Identifier: MIT
pragma solidity 0.8.27;

import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";

/// Configuration only. Gameplay and encrypted state belong in later phases.
abstract contract KairoBase is ZamaEthereumConfig {
    uint16 public constant LEVEL_LIMIT = 500;
}
