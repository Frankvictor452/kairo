# Separate Railway pilot service

Keep the existing website and V1 unchanged. Create a **new** Railway service from the reviewed repository branch with root directory /, one replica, a persistent volume mounted at /data and a generated public HTTPS domain. Set RAILWAY_DOCKERFILE_PATH to ops/session/Dockerfile. Use the image start command, Railway's injected PORT and /health for the health check. Do not reuse the web start command. Do not give this service deployer credentials. Review the service cost before enabling it.

Set these service-only variables before the first boot.

- SESSION_RELAY_ENABLED = preflight
- SESSION_LEDGER = /data
- SESSION_SPONSOR_ADDRESS = public sponsor EOA
- SESSION_ENGINE = checksummed predicted address from the latest successful workflow. Check the deployment nonce has not changed.
- SESSION_PLAYER = public address of the pilot player, distinct from the sponsor and deployer
- SESSION_ORIGIN = exact isolated pilot frontend HTTPS origin without a trailing slash or path. Use a stable preview alias registered with Reown. The public production site is https://playkairo.vercel.app and must stay on V1 during the trial.
- SEPOLIA_RPC_URL = private Sepolia HTTPS endpoint
- SESSION_SPONSOR_KEY = dedicated test sponsor key. Set it only in Railway's protected service variables. Never share it in chat or store it in the repository.

Preflight creates the identity and a public random marker on the empty volume, checks the sponsor key matches its configured address, verifies funding and Sepolia, and rejects all gameplay submissions. GET /health shows the public marker, expected address, origin, sponsor and mode. Restart once and compare the marker. A changed marker means persistence is unverified. OPTIONS /session with the exact Origin must return 204. A different origin must return 403. No transaction is needed for these checks.

After the verified deployment, preflight will refuse to start against an occupied address. Only after confirming the actual address, bytecode, sponsor, verification and spending approval, switch SESSION_RELAY_ENABLED to approved-sepolia on the same volume. Keep the same identity and never clear reservations. Stop the service on any discrepancy. The release gates and rollback in ../../docs/SESSION-OPS.md still apply.

## Connect Image without a GitHub connection

1. In GitHub Actions open **Relay container**. The publish job tests the image with an offline HTTPS fixture, two ports and a persistent volume. Its summary records a unique tag including the full commit, run and attempt. GHCR tags can move. Use the immutable digest for deployment.
2. GHCR initially creates private packages. The package owner can open [package settings](https://github.com/users/Frankvictor452/packages/container/kairo-relay/settings) and select **Danger Zone → Change visibility → Public**. This makes every package version public. Rerun only the failed anonymous job if needed. Wait for the anonymous pull to pass.
3. In the dedicated Railway service use **Connect Image** with the full ghcr.io/frankvictor452/kairo-relay@sha256 digest reference from the successful job. Leave the registry credentials, custom build and start commands empty. Skip the source build variables. Mount the persistent volume at /data, configure the service variables above and keep SESSION_RELAY_ENABLED set to preflight.
4. Confirm /health responds with preflight and the same volumeId after a restart. Keep the previous digest for rollback. Never delete or restore an old ledger to retry a transaction.

[First verified anonymous pull](https://github.com/Frankvictor452/kairo/actions/runs/49254244545) for linux/amd64, tested with an offline RPC fixture. Paste this digest into Connect Image.

```text
ghcr.io/frankvictor452/kairo-relay@sha256:94b9dfb5084d9729042cc8e666d6a9b3362ee80d1409dd0256bfac89d446ee45
```
