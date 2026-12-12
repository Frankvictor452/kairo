# Deployment plan

Phase 2 includes Sepolia-only deployment and explorer verification commands. No deployment is recorded.

## Frontend

Use Vercel with apps/web as project root, Next.js preset, Node 24 and workspace root files included. Use the root npm lockfile and the web build script. Do not run the combined Solidity build on Vercel. Verify a preview build, portrait behavior and mobile rendering before production.

The shell needs no environment variables. Later copy only the public section of .env.example to apps/web/.env.local. Use a browser-safe public endpoint with no credentials. Verify network and contract address before enabling actions. Load the browser SDK client-side only and verify WASM, worker, CORS and isolation requirements against the chosen release.

## Contracts

1. Use a clean checkout and run npm ci, npm test, npm run typecheck, npm run lint and npm run build. Review the exact Standard JSON compiler input before source publication. Confirm the [v0.11 Sepolia hosts](https://docs.zama.org/protocol/solidity-guides/v0.11/smart-contract/configure/contract_addresses.md) are current. Code presence alone does not establish host authenticity.
2. In a private POSIX deployment shell, inject SEPOLIA_RPC_URL, SEPOLIA_DEPLOYER_ADDRESS and SEPOLIA_DEPLOYER_KEY from a protected secret store. Use a dedicated disposable Sepolia signer funded only with test ETH. No frontend, command-line literal or committed file should receive the key. The script uses ethers 6 directly. Hardhat account configuration remains empty.
3. Run `npm run deploy:sepolia -w chain` only when ready to spend test ETH. It checks chain 11155111, five host addresses and signer identity, broadcasts once, waits two confirmations and compares runtime bytecode, protocol ID and level limit. If interrupted, reconcile the transaction before retrying. Record the resulting address and transaction hash.
4. In a separate shell without the signing key, supply SEPOLIA_RPC_URL, CRE_ADDRESS and ETHERSCAN_API_KEY. Run `npm run verify:sepolia -w chain` from the same revision to check runtime code and submit compiler input to Etherscan V2. Confirm the explorer result independently if polling times out.
5. Record commit, runtime hash and explorer URL. Test encrypted inputs, user decryption and ACL denials with two test accounts before enabling gameplay. A successful deployment alone cannot prove relayer interoperability.

Follow the [Zama template](https://github.com/zama-ai/fhevm-hardhat-template) compiler settings for Solidity 0.8.27 and Cancun. Check the [plugin peer requirements](https://www.npmjs.com/package/@fhevm/hardhat-plugin) before changing Hardhat 2 or Relayer SDK 0.4.1. npm marks this SDK deprecated in favor of @zama-fhe/sdk. Revalidate supported Sepolia contracts and SDK interoperability before writing live integration. Upgrade in a tested set if required.

The [Next installation guide](https://nextjs.org/docs/app/getting-started/installation) requires Node 20.9 or higher. The SDK requires 22 or higher. [Fiber 9](https://r3f.docs.pmnd.rs/getting-started/installation) pairs with React 19. Wagmi 3 uses Viem 2 and TanStack Query 5. Next uses the TypeScript compiler API because CLI configuration parsing failed in the build environment.

Before release rerun checks, review permissions, deploy a concrete implementation, verify source and bytecode and record address, chain, transaction, ABI hash, compiler and commit. Confirm live ACL tests before promoting frontend configuration. Roll back the frontend on mismatches and disable writes until reconciled.
