import "@nomicfoundation/hardhat-ethers";
import "@fhevm/hardhat-plugin";
import type { HardhatUserConfig } from "hardhat/config";
const url = process.env.SEPOLIA_RPC_URL;
const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.27",
    settings: { evmVersion: "cancun", optimizer: { enabled: true, runs: 200 } },
  },
  networks: url ? { sepolia: { url, chainId: 11155111, accounts: [] } } : {},
};
export default config;
