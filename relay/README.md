# KAIRO · one-player Supabase relay

This directory is an independent Node 24 project. V1, Railway, Vercel's existing game project and the frontend pin do not need changes. The release guard in lib/handler.mjs has **no approved engine**. Changing an environment variable alone cannot enable writes. No live proof, wallet prompt count or production hosting claim is implied by passing these tests.

## Hosting decision first

[Vercel's terms](https://vercel.com/legal/terms) limit Hobby to personal or non-commercial use. A small, free Sepolia test has low expected usage but a prize-seeking bounty is not explicitly cleared by that clause. Confirm eligibility with Vercel before hosting this pilot. Ask whether a personal, free-to-play Sepolia demo entered for a cash bounty can use Hobby for a server-side sponsor relay. If unclear, leave it offline and use the verified V1 evidence for the deadline. No upgrade is needed to run the tests.

[Supabase Free](https://supabase.com/pricing) lists two active projects, 500 MB database storage and 5 GB egress. An inactive project can pause after a week. Do not assume point-in-time recovery. [Hobby limits](https://vercel.com/docs/plans/hobby) apply across usage. [Hobby cron](https://vercel.com/docs/cron-jobs/usage-and-pricing) cannot run a frequent worker. The relay reconciles on demand and before the next action. No scheduler, RAM lock or writable disk is required. A suspended project stops progress safely.

## Mobile setup

1. On your phone open the dedicated **kairo-relay** project in [Supabase](https://supabase.com/dashboard). Use desktop site mode if the left menu is hidden. Do not reuse an unrelated database. Use Free and leave paid features off.
2. Open [the migration](supabase/migrations/001_pilot.sql), tap Raw and copy the entire file. In Supabase open **SQL Editor → New query**, paste it and tap **Run** once. It creates two private tables, a singleton lock row and one RPC. If a table already exists, stop and inspect it. Never drop, truncate or rerun against an existing pilot ledger.
3. Under **Project Settings → API Keys** create a dedicated server secret key starting with sb_secret_. Keep this in a password manager. This key carries elevated project privileges. Restrict this project to the pilot. Copy the HTTPS project URL from Connect or Data API settings, without a trailing slash or /rest/v1. Enable the Data API for public only as needed. Never expose the kairo schema. Do not use a publishable key or put the secret in a phone HTTP testing website.
4. Only after confirming Hobby eligibility, import the repository as a **separate** project on Vercel with root **relay**, framework **Other**, Node **24.x** and no custom build or start command. Use the reviewed release branch as production for that separate project. Disable untrusted preview deployments and automatic deployment of unreviewed revisions. Do not change the game project. Set the following variables as **Sensitive**, production scope only, before deploying. Do not use NEXT_PUBLIC, commit any .env file, share any keys, or grant repository workflows these credentials.
5. Leave the relay in preflight. From a trusted terminal use the operator commands below. If you only have your phone, use a trusted local terminal with hidden input. Avoid putting tokens in browser URLs or cloud API clients. Do not give anyone your Supabase login.

| Server variable         | Setting                                                                                                                           |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| SUPABASE_URL            | Dedicated https://PROJECTREF.supabase.co URL                                                                                      |
| SUPABASE_SECRET_KEY     | Dedicated server secret from step 3                                                                                               |
| SESSION_RELAY_ENABLED   | preflight                                                                                                                         |
| SESSION_ENGINE          | Freshly predicted V2 address from the read-only deployment preflight, or verified V2 once deployed. Never V1                      |
| SESSION_SPONSOR_ADDRESS | Dedicated Sepolia sponsor public EOA                                                                                              |
| SESSION_SPONSOR_KEY     | Matching dedicated test EOA key. Never use the player's or deployer's key                                                         |
| SESSION_PLAYER          | Authorized gameplay EOA only                                                                                                      |
| SESSION_ORIGIN          | Exact isolated game preview HTTPS origin without a path or trailing slash                                                         |
| SEPOLIA_RPC_URL         | Restricted HTTPS Ethereum Sepolia RPC                                                                                             |
| SPONSOR_START_NONCE     | Decimal sponsor transaction count from a trusted RPC, after confirming latest equals pending. Freeze this baseline before binding |
| RELAY_RECOVERY_KEY      | 32 random bytes as 64 lowercase hexadecimal characters. Generate privately with a password manager and back it up separately      |
| RELAY_ADMIN_TOKEN       | Independent high-entropy random secret of at least 32 characters for operator calls                                               |

Stop any other service with the sponsor key, including Railway. Do not bind if any other pilot transaction has been attempted or its status is uncertain. Do not rotate the recovery key, change the nonce baseline or restore an earlier database to continue a run.

### Operator commands

Use a trusted Bash terminal with tracing and history capture of secrets disabled. Replace only the URL. The token is read without echo, sent through stdin to curl and never stored in command-line arguments.

```bash
set +x
base=https://YOUR-RELAY.vercel.app
read -rs -p "Admin token " token
echo
relay_admin() {
  printf 'Authorization: Bearer %s\n' "$token" |
    curl --fail-with-body -sS --proto '=https' -H @- -H 'Content-Type: application/json' \
      --data "{\"action\":\"$1\"}" "$base/api/admin"
}
relay_admin bind
curl --fail-with-body -sS "$base/api/health"
relay_admin reconcile
unset token
```

Bind checks chain identity, sponsor, funding and nonce before writing the permanent pilot binding. It is idempotent only for the same identity. The health response checks database access and returns public metadata. Verify mode, origin, sponsor and engine. Reconcile reports deployed=false for an empty candidate address. That is not successful V2 verification. Use reconcile after any interruption and again after the last sponsored receipt. Inspect the canonical block and status before acting. Generic HTTP 503 is intentional on database or verification failure. Check URL, key scope, API access, migration, nonce, engine and funding without printing secrets.

The future browser endpoint is /api/session. OPTIONS accepts the exact pilot origin. An allowed POST currently returns 503 in preflight, including after binding. No wallet or sponsor transaction is required for these setup checks.

## Boundaries and recovery

- Existing contract actions and Zama input generation, owner-bound verification and output ACLs are unchanged. A normal fresh run targets entry and extraction approvals, a single gas-free private read signature and five sponsored steps. Recovery after reload may require additional wallet interactions and separate approval. The relay never asks for hidden plaintext, decryption keys or player wallet credentials.
- The single pilot binds engine, chain 11155111, player, sponsor, initial wallet nonce and recovery key fingerprint. It accepts run 1 only. Before a future sponsored submission the server checks bytecode, protocol, level cap, grant expiry, current room, expected player nonce, sponsor nonce and balance. A simulation of the exact play call validates the session signature and proof. The browser cannot supply gas fields, recipient or ETH value. The database admits 20 attempts per fixed minute across instances. This protects sponsorship, not hosting quotas against denial of service.
- The exclusive Postgres row lock serializes reservations. Slots 1–5, one unique sponsor nonce per slot, no gaps, one unfinished slot, confirmed predecessor required. Workers may independently sign in memory. Only the durable winning envelope is eligible for a single atomic send claim. Each slot reserves 1,900,000 gas × 0.1 gwei = 0.00019 ETH even on a revert. Total sponsor maximum is 0.00095 ETH. Together with V2 deployment at 0.0002 and two separately wallet-approved requests at 0.0001 each, the proposed ceiling is **0.00135 Sepolia ETH**. These last limits belong to the deployment script and frontend. Reject wallet fee edits, additional sends or funding transfers outside approval.
- **prepared** means the hash and AES-256-GCM sealed signed bytes committed before a send was claimed. Recovery verifies the original binding, hash, caller, calldata and exact fees. A future reviewed active release can recover a prepared hash through the protected recover-prepared action after revalidation. A different intent cannot replace it. This action is blocked in this release.
- **sending** includes uncertain outcomes. A confirmed database claim is required immediately before dispatch. Database errors before acknowledgement prevent dispatch. PostgreSQL and Ethereum cannot commit atomically. A crash after claiming and before sending can strand a slot. Never release it on a timer. Never automatically resend, increase fees, skip nonces or create a fresh payment. Look up the stored hash, pending and latest nonce and reconcile. An unresolvable claim stops the pilot.
- **confirmed** or **reverted** requires two confirmations, matching sponsor, engine, fee bounds and canonical block hash. Recheck settled hashes on each reconciliation. A reorg, conflict, lost ledger, unexplained nonce, failed transaction or decryption error requires operator review. Protect backups and keep the server key inaccessible to the database. The service key is privileged even with RLS. Disable or revoke access on suspected exposure.
- Hosted validation still requires a separately reviewed engine pin and an isolated test with real Supabase Data API, Zama, Sepolia and mobile wallets. Do not merge an active pin to the game or claim eligibility, migration, FHE success or two prompts based on offline tests.

## Tests

Run npm ci --ignore-scripts and npm test from relay. The isolated workflow runs npm run test:db against a fresh PostgreSQL 17 service with local role fixtures. It never connects to hosted Supabase or sends transactions. Do not point those tests at an existing project. The fixture credentials in CI work only against its disposable local database.

## Verify a fresh Vercel production build on mobile

1. In **kairo-relay → Settings → Git** check Frankvictor452/kairo. Under **Build and Deployment** choose Root Directory `relay`, Other and Node 24.x. Turn off dashboard command and output overrides. Leave the ignored build step on Automatic. The separate package and lockfile are outside the game workspaces. Keep secrets production-only and mode `preflight`.
2. Under **Domains** check that kairo-relay-drab.vercel.app belongs to this project. Under **Environments → Production** confirm the tracked branch. After review and merge, use **Deployments → … → Create Deployment** with the new production commit. Do not promote a preview built without production variables.
3. Look for `KAIRO relay only` in the logs and all three functions under deployment Resources. Stop if Next.js builds. Check the deployment URL and production domain separately at `/index.json` (static identity only) and `/api/health` (live function). If only the deployment URL works, inspect production promotion and domain assignment. Never disable deployment protection to test a preview.
4. JSON 503 means the handler failed closed. Check production settings and ledger binding before expecting 200 with mode preflight. An HTML game 404 means the wrong artifact is serving the request. Never put credentials in the URL. Do not reapply the migration or reset a ledger to fix routing.

If Git deployments still build the game, use a trusted terminal with Vercel CLI and a clean checkout of the reviewed commit. Run `git archive HEAD:relay | tar -x -C "$EMPTY_DIRECTORY"` with EMPTY_DIRECTORY set to a new empty folder outside the repository. Change into that folder. Run `vercel login`, then `vercel link --project kairo-relay` under the correct team. Confirm the linked project ID against Settings. For this standalone upload the dedicated project's Root Directory must be **.** and Git auto-deploys must be disconnected for that project alone. Run `vercel deploy --prod` only after checking the target and preflight settings. This upload contains no game source. Do not use this fallback from the repository root.
