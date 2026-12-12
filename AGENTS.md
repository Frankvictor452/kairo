# Working on KAIRO

Read README and docs/TASKS.md first. Keep changes within the active milestone. Preserve the original license and log provenance for every asset. Never publish, sign or deploy as part of a local build.

- Use Node 24 and npm from the root. Commit lockfile updates. Check upstream peer ranges before upgrades, especially the Zama plugin and SDK pair.
- Keep render loops, input and public assets in apps/web. Use Zustand for ephemeral UI only. Keep authority in chain/contracts. Review docs/FHE.md and docs/SECURITY.md before changing data flows.
- Never put a secret in a fixture derived from live state, manifest, bundle, log, URL, event or analytics. Local mock results must be labelled. Never ask for private keys.
- Add regression tests for changed rules. Run npm run format:check, npm run lint, npm run typecheck, npm test and npm run build. Review Solidity separately. Record gaps and update docs when boundaries change.
- Keep the tutorial first. Do not mark a level playable or a transaction successful without corresponding evidence.
