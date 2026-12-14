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

## Existing service with a broken dashboard source picker

Use the manual **Railway relay preflight** GitHub workflow. It calls the [public API](https://docs.railway.com/integrations/api) directly. Neither a Railway GitHub App installation nor a GitHub registry credential is required. The digest is fixed in railway.mjs. It does not run on pushes.

1. On your phone, open the existing Railway project. Tap the project settings gear, then Tokens → New Token. Choose the environment containing kairo-relay, name it kairo-preflight and copy it immediately. If the controls are hidden, use your browser's desktop site option. Use a project token scoped to that environment. Avoid account tokens.
2. In [GitHub Environments](https://github.com/Frankvictor452/kairo/settings/environments) create railway-preflight and restrict deployments to main. Under Environment secrets tap Add environment secret. Name it RAILWAY_TOKEN, paste the token and save. Keep this token out of chat, workflow inputs, the relay image and frontend variables. Project tokens can access other services in their environment, so revoke it after use.
3. Confirm the existing service is named exactly kairo-relay, has no custom start or pre-deploy command and uses a single replica. Attach one persistent volume at /data if absent. Preserve any existing data. Keep the private RPC endpoint, sponsor key, player, sponsor address, predicted engine and isolated origin in that service as described above. No repository or image connection is needed in the dashboard. Check the predicted address again if the deployer nonce changed.
4. After merging the workflow, open [Actions](https://github.com/Frankvictor452/kairo/actions/workflows/railway-relay.yml) → Run workflow → main → check. This validates scope, service selection, domain lookup and volume without reading secret values or making changes. If successful, run again with deploy.
5. Deploy upserts only SESSION_RELAY_ENABLED=preflight and SESSION_LEDGER=/data without replacing other variables. It sets the image and HTTP /health check, rechecks the volume, reuses or creates a Railway domain for this service and monitors deployment. Verify the printed HTTPS /health URL, sponsor, expected engine and origin, and compare the volume marker after a restart. If a step fails after a change, inspect Railway before retrying. Stop the relay if the health response is unexpected. No step activates sponsored gameplay.

[Railway trial details](https://docs.railway.com/pricing/free-plan) allow deployments but Limited Trial restricts outbound connections, including potentially the RPC. Check remaining credits and verification status. The API cannot override plan restrictions. An authentication error alone does not diagnose a trial restriction.

If Railway blocks this workload, a paid [Render Web Service from an image](https://render.com/docs/deploying-an-image) supports [persistent disks](https://render.com/docs/disks). The free tier lacks durable storage. Use one instance with a new /data disk and /health. This image currently uses Railway-specific detection for dynamic port binding and mount verification. On Render set RAILWAY_SERVICE_ID=render-compat and RAILWAY_VOLUME_MOUNT_PATH=/data in addition to the service settings above. The code still requires an actual mount at /data. Verify preflight and persistence before use. Do not run competing services or start with a fresh ledger if any slots have already been reserved.
