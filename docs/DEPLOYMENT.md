# Deployment plan

Nothing is deployed in Phase 1. No deployer or signing logic is configured.

## Frontend

Use Vercel with apps/web as project root, Next.js preset, Node 24 and workspace root files included. Use the root npm lockfile and the web build script. Do not run the combined Solidity build on Vercel. Verify a preview build, portrait behavior and mobile rendering before production.

The shell needs no environment variables. Later copy only the public section of .env.example to apps/web/.env.local. Use a browser-safe public endpoint with no credentials. Verify network and contract address before enabling actions. Load the browser SDK client-side only and verify WASM, worker, CORS and isolation requirements against the chosen release.

## Contracts

Export SEPOLIA_RPC_URL in the contract shell for read-only Hardhat access to chain 11155111. No private key belongs in this project. Add reviewed signing through a separate secure signer in a future phase.

Follow the [Zama template](https://github.com/zama-ai/fhevm-hardhat-template) compiler settings for Solidity 0.8.27 and Cancun. Check the [plugin peer requirements](https://www.npmjs.com/package/@fhevm/hardhat-plugin) before changing Hardhat 2 or Relayer SDK 0.4.1. npm marks this SDK deprecated in favor of @zama-fhe/sdk. Revalidate supported Sepolia contracts and SDK interoperability before writing live integration. Upgrade in a tested set if required.

The [Next installation guide](https://nextjs.org/docs/app/getting-started/installation) requires Node 20.9 or higher. The SDK requires 22 or higher. [Fiber 9](https://r3f.docs.pmnd.rs/getting-started/installation) pairs with React 19. Wagmi 3 uses Viem 2 and TanStack Query 5. Next uses the TypeScript compiler API because CLI configuration parsing failed in the build environment.

Before release rerun checks, review permissions, deploy a concrete implementation, verify source and bytecode and record address, chain, transaction, ABI hash, compiler and commit. Confirm live ACL tests before promoting frontend configuration. Roll back the frontend on mismatches and disable writes until reconciled.
