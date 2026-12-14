# KAIRO

**500 stolen relics. One promise.**

A mobile-first 3D adventure in development for the Zama Developer Program Mainnet Season 5 bounty. The target network is Ethereum Sepolia.

[Production screenshot gallery and test boundaries](docs/PLAYTEST.md)

Choose **Play adventure → Offline practice** for a self-contained training run with public sample clues. Select **Connect wallet** for a browser extension or WalletConnect. Mobile visitors can pair from Chrome or Safari. Desktop visitors can scan the QR with their phone. [Set the Reown project ID at build time](docs/DEPLOYMENT.md#enable-walletconnect). A new live player needs eight gas-paying transactions and a private read authorization. Never import keys into the game. See the [browser guide](docs/FRONTEND.md) and [deployment instructions](docs/DEPLOYMENT.md).

![Sunken Pass menu](docs/screens/menu.png)

[Village](docs/screens/tutorial.png) · [Scanner](docs/screens/scanner.png) · [Extraction](docs/screens/extraction.png) · [Homecoming](docs/screens/result.png) — Chromium practice screenshots.

Phase 2 adds the Confidential Relic Engine for the first tutorial. Run `npm test -w chain` for the local mock demonstration. The success test solves the shrine puzzle from authorized feedback and extracts once. The frontend remains a landscape title screen with no wallet or playable levels. The [initial Sepolia validation](docs/PHASE_2B.md) and [completed recovery](docs/PHASE_2C.md) cover the first contract tutorial. See the [frontend integration guide](docs/FRONTEND.md).

## Local setup

Use Node 24 and npm 11. From the repository root run

```sh
npm ci
npm run dev
```

Open http://localhost:3000 in landscape. No environment variables or wallet required. First contract compilation needs access to Solidity compiler downloads. See [testing](docs/TESTING.md) for checks and [deployment](docs/DEPLOYMENT.md) for configuration.

## Project map

- apps/web/src/app holds the Next.js shell and local fonts. apps/web/src/game holds the public catalog. Scene.tsx animates the hero and camera, world.ts builds the landscape, rules.mts describes transitions and chain/live.ts handles the injected wallet.
- chain/contracts and chain/test use Hardhat with a separate CommonJS TypeScript configuration. Browser code must never import Hardhat.
- [Product](docs/PRODUCT.md) · [Gameplay](docs/GAMEPLAY.md) · [Design](docs/DESIGN.md) · [Levels](docs/LEVELS.md)
- [FHE design](docs/FHE.md) · [Security](docs/SECURITY.md) · [Roadmap](docs/TASKS.md) · [Contributor rules](AGENTS.md)

MIT for repository code. Dependencies and fonts retain their own licenses.

WalletConnect integration · Portions © 2025 Reown, Inc. All Rights Reserved. See the [WalletConnect Community License](apps/web/public/walletconnect-license.txt).

[Phase 7E session pilot](docs/SESSIONS.md) is disabled pending separate deployment approval and live verification.
