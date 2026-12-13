# Roadmap and acceptance gates

1. **Foundation** — repository structure, local title, catalog guardrails, documentation and repeatable local checks. No playable content.
2. **Confidential Relic Engine** — tutorial rules and local mock coverage implemented. The [first three live calls](PHASE_2B.md) passed. [Phase 2C](PHASE_2C.md) completed the original run through extraction and measured latency. Any future transactions need separate approval. No browser gameplay in this milestone.
3. **Polished tutorial** — complete puzzle, guardian, trap, provisional inventory, extraction, encrypted persistence and reconnect. Add licensed art, sound and accessible controls. Pass device, security and unaided player tests for level 1.
4. **Five-level pilot** — validate new templates and difficulty progression for 2–5. Stress test campaign storage and fixed-work encrypted updates with synthetic data. Keep level 1 as a regression fixture.
5. **Bounty release** — verify current program terms, publish verified Sepolia contracts and frontend, document setup and limitations, demonstrate a full recovery and failed unauthorized decryption.
6. **Campaign expansion** — unlock further production in reviewed regional batches only after performance, content quality and encrypted storage costs are proven.

Track deprecated Relayer SDK and ESLint packages before release. Recheck npm audit with each lockfile change. Root overrides target ethers, Mocha, Sentry and solc. See SECURITY.md for the development dependency review. Reassess overrides when upgrading tooling.

Sunken Pass now has a browser practice loop and a Sepolia wallet adapter. Release gates remain physical phone performance, user testing, browser wallet and relayer validation, interrupted transaction recovery and Vercel preview verification. The deployed engine supports one tutorial. Additional regions require separate contract and content work.
