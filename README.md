# KAIRO

**500 stolen relics. One promise.**

A mobile-first 3D adventure in development for the Zama Developer Program Mainnet Season 5 bounty. The target network is Ethereum Sepolia.

Phase 2 adds the Confidential Relic Engine for the first tutorial. Run `npm test -w chain` for the local mock demonstration. The success test solves the shrine puzzle from authorized feedback and extracts once. The frontend remains a landscape title screen with no wallet or playable levels. The [initial Sepolia validation](docs/PHASE_2B.md) and [completed recovery](docs/PHASE_2C.md) cover the first contract tutorial. See the [frontend integration guide](docs/FRONTEND.md).

## Local setup

Use Node 24 and npm 11. From the repository root run

```sh
npm ci
npm run dev
```

Open http://localhost:3000 in landscape. No environment variables or wallet required. First contract compilation needs access to Solidity compiler downloads. See [testing](docs/TESTING.md) for checks and [deployment](docs/DEPLOYMENT.md) for configuration.

## Project map

- apps/web/src/app holds the Next.js shell and local fonts. apps/web/src/game holds the public catalog. Future scene, input, state and chain adapters live alongside it.
- chain/contracts and chain/test use Hardhat with a separate CommonJS TypeScript configuration. Browser code must never import Hardhat.
- [Product](docs/PRODUCT.md) · [Gameplay](docs/GAMEPLAY.md) · [Design](docs/DESIGN.md) · [Levels](docs/LEVELS.md)
- [FHE design](docs/FHE.md) · [Security](docs/SECURITY.md) · [Roadmap](docs/TASKS.md) · [Contributor rules](AGENTS.md)

MIT for repository code. Dependencies and fonts retain their own licenses.
