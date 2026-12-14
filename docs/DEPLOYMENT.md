# Deployment plan

Phase 2 includes Sepolia-only deployment and explorer verification commands. The [verified Sepolia engine](https://sepolia.etherscan.io/address/0xa11A479F973DDd1CadDfEdE90DD3333Ba00995AE#code) is recorded in apps/web/src/chain/sepolia.json. Do not redeploy to run validation.

## Frontend

Import the repository with project root `apps/web`, the Next.js preset, Node.js 24.x and default output. Enable **Include source files outside of the Root Directory in the Build Step**. The web manifest and repository root both require Node 24.x. Clear any conflicting dashboard overrides. The committed `apps/web/vercel.json` runs these commands from the project root.

| Step    | Command                            |
| ------- | ---------------------------------- |
| Install | `cd ../.. && npm ci --include=dev` |
| Build   | `npm run build`                    |

The install step uses the shared workspace lockfile. TypeScript and the Node, React and React DOM declarations are direct web development dependencies needed during the build. Keep lifecycle scripts enabled for the SDK prebuild. The frontend build skips Hardhat. Practice and injected wallets work without configuration. WalletConnect uses KAIRO’s public project ID by default. Never copy chain credentials into Vercel.

For the first redeploy select the fixed commit and disable the existing build cache. Check for Node 24.x and a completed TypeScript phase in the logs. npm can warn about the optional native keccak binding used by the SDK and Hardhat. The package provides a JavaScript fallback. No broad install-script approval is required.

Serve at the HTTPS origin root. The web prebuild copies the pinned SDK, license, WASM modules and worker to public assets. Preserve COOP same-origin and COEP require-corp from next.config.mjs. Verify /workerHelpers.js, /kms_lib_bg.wasm, /tfhe_bg.wasm and /zama/relayer-sdk-js.js return 200, with application/wasm for both modules. Test crossOriginIsolated, wallet injection, archive reads and Zama relayer access on preview. Avoid adding cross-origin analytics or scripts to gameplay.

### Enable WalletConnect

The provider reads `NEXT_PUBLIC_REOWN_PROJECT_ID` directly at build time. A nonblank value takes precedence. If omitted or blank, `apps/web/src/chain/wallet.mts` supplies KAIRO’s public application ID. Forks should configure their own ID. This is a public client identifier, never a wallet secret.

1. Sign in at [Reown Dashboard](https://dashboard.reown.com/). Create a web app project for KAIRO or open an existing project. Copy its **Project ID**. No signing key or secret API token is needed.
2. In the Reown project's origin allowlist add `https://playkairo.vercel.app` and keep `https://play-kairo.vercel.app` if using the older alias. Add the exact preview origin separately for staging and `http://localhost:3000` only for local testing. Prefer a separate ID for previews. Wallet metadata uses the matching production origin for these two hostnames. Browser network policies must allow HTTPS reads to ethereum-sepolia-rpc.publicnode.com and sepolia.drpc.org.
3. In Vercel open **KAIRO → Settings → Environment Variables**. Add `NEXT_PUBLIC_REOWN_PROJECT_ID` with the copied ID, scoped to Production. Set a Preview value for the branch if testing a preview. Save, then redeploy the desired commit. Next.js inlines this public ID during the build. Never substitute a private credential. For local development use apps/web/.env.local and restart Next.js.
4. Keep the existing framework, commands and isolation headers. Confirm the wallet chooser enables **WalletConnect · Mobile or QR**. If the old missing-ID message appears, verify the production domain points at the latest deployment and refresh the browser. Check allowlists and relay access if pairing fails. Avoid analytics on pairing screens. Allow HTTPS and secure WebSocket connections to Reown/WalletConnect if adding a network policy.
5. On a phone select MetaMask Mobile or Trust Wallet, approve Ethereum Sepolia, then return to the original tab. On desktop scan from the wallet app. Verify session restoration on refresh, private read authorization and disconnect. No write is needed to connect. Use a separate approval before any test transaction.

Review [Reown's license](../apps/web/public/walletconnect-license.txt) before scaling. The included version specifies commercial licensing above 500 monthly active users or 2,500,000 monthly RPCs. No paid service was provisioned.

## Contracts

1. Use a clean checkout and run npm ci, npm test, npm run typecheck, npm run lint and npm run build. Review the exact Standard JSON compiler input before source publication. Confirm the [v0.11 Sepolia hosts](https://docs.zama.org/protocol/solidity-guides/v0.11/smart-contract/configure/contract_addresses.md) are current. Code presence alone does not establish host authenticity.
2. In a private POSIX deployment shell, inject SEPOLIA_RPC_URL and SEPOLIA_DEPLOYER_ADDRESS from a protected secret store. Use a dedicated disposable Sepolia signer funded only with test ETH. No frontend, command-line literal or committed file should receive the key. The script uses ethers 6 directly. Hardhat account configuration remains empty.
3. Run `npm run preflight:sepolia -w chain` first with only the RPC URL and public deployer address. Check the balance, current fee quote and estimated gas. Only after explicit approval, inject the signing key for one invocation of `CRE_APPROVAL=deploy-sepolia npm run deploy:sepolia -w chain`. It checks chain 11155111, five host addresses and signer identity, broadcasts once, waits two confirmations and compares runtime bytecode, protocol ID and level limit. If interrupted, reconcile the transaction before retrying. Record the resulting address and transaction hash.
4. In a separate shell without the signing key, supply SEPOLIA_RPC_URL, CRE_ADDRESS and ETHERSCAN_API_KEY. Run `npm run verify:sepolia -w chain` from the same revision to check runtime code and submit compiler input to Etherscan V2. Confirm the explorer result independently if polling times out.
5. Record commit, runtime hash and explorer URL. Test encrypted inputs, user decryption and ACL denials with two test accounts before enabling gameplay. A successful deployment alone cannot prove relayer interoperability.

Follow the [Zama template](https://github.com/zama-ai/fhevm-hardhat-template) compiler settings for Solidity 0.8.27 and Cancun. Check the [plugin peer requirements](https://www.npmjs.com/package/@fhevm/hardhat-plugin) before changing Hardhat 2 or Relayer SDK 0.4.1. npm marks this SDK deprecated in favor of @zama-fhe/sdk. Revalidate supported Sepolia contracts and SDK interoperability before writing live integration. Upgrade in a tested set if required.

The [Next installation guide](https://nextjs.org/docs/app/getting-started/installation) requires Node 20.9 or higher. The SDK requires 22 or higher. [Fiber 9](https://r3f.docs.pmnd.rs/getting-started/installation) pairs with React 19. Wagmi 3 uses Viem 2 and TanStack Query 5. Next uses the TypeScript compiler API because CLI configuration parsing failed in the build environment.

Before release rerun checks, review permissions, deploy a concrete implementation, verify source and bytecode and record address, chain, transaction, ABI hash, compiler and commit. Confirm live ACL tests before promoting frontend configuration. Roll back the frontend on mismatches and disable writes until reconciled.

## Private preflight and live test

In Alchemy create a dedicated Ethereum app, enable Sepolia, and copy its HTTPS endpoint from the network settings. Restrict this app to Sepolia and set usage limits. Never place its key in a NEXT_PUBLIC variable. Use a separate test wallet with no mainnet assets.

In managed Codex Cloud, use the workspace Vault and bind the full endpoint to SEPOLIA_RPC_URL in the selected environment. Set SEPOLIA_DEPLOYER_ADDRESS to the checksummed public address of the test signer. Allow HTTPS to eth-sepolia.g.alchemy.com and, for live SDK checks, relayer.testnet.zama.org. Verification needs api.etherscan.io. Publish changes and use the updated instance. Keep signing credentials outside the agent runtime whenever possible. Classic Codex setup secrets are removed before agent execution. Never persist them to the checkout or a startup file. GitHub Actions secrets are independent of the Codex environment.

The dispatch workflow defaults to checking secret presence. After review and merge to main, select preflight to estimate using only the endpoint and address. The deploy operation is a separate manual broadcast and must wait for approval. Restrict access to the deployment workflow. Never retry blindly after a timeout. The 20% gas buffer times the quoted maximum fee per gas is a budget ceiling for that quote. A later deployment refreshes the quote.

## Phase 2B validation

The KAIRO Phase 2B workflow uses only SEPOLIA_RPC_URL and a separate funded SEPOLIA_PLAYER_KEY. Its default preflight checks identity, runtime, ABI, network and SDK proof generation and quotes registration without signing a transaction. The test reads the pinned address from its implementation and checks it against the frontend record. It rejects an already registered player or pending nonce.

Only select play with explicit authorization for a new run. Three sequential zero-value transactions reserve the full buffered gas limit times the maximum fee per gas before signing. The running ceiling is the smaller of the initial balance and 0.001 Sepolia ETH. Unused gas never replenishes it. Quotes for later calls depend on earlier state. An interruption or failed check can therefore leave a partial run. Do not rerun to diagnose a decryption failure. Reconcile receipts and perform read-only checks first.

The installed SDK is deprecated. The [official authentication guide](https://docs.zama.org/protocol/sdk/guides/relayer-api-keys.md) lists Sepolia as open without a Zama API key. Keep RPC credentials private.
