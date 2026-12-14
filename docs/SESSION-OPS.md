# Session pilot operator runbook

Production stays on V1. No deployment or relay starts on push. The pilot has separate progression, an independent sponsor and one funded attempt. Do not import V1 wallets into the sponsor service.

## Approval boundaries and reserve

No spend is authorized by this guide. Obtain separate approval for deployment, funding and gameplay. Requote immediately before each operation. All amounts here are Sepolia ETH.

| Operation               | Proposed limit | Enforcement                                                             |
| ----------------------- | -------------: | ----------------------------------------------------------------------- |
| V2 creation             |         0.0002 | Buffered gas × maximum fee, signed by deployer                          |
| Five background actions |        0.00095 | Five unique slots × 1,900,000 gas × 0.1 gwei                            |
| Entry and extraction    |   0.0002 total | Frontend requests at most 0.0001 each. Reject larger wallet adjustments |
| Total reserve           |        0.00135 | Excludes funding transfers, renewals, manual recovery and retries       |

Sponsor needs 0.00019 to cover one maximum send. Reserve 0.00095 for the full trial. The player needs 0.0002 to cover both proposed maximums. Replenish neither automatically. The contract restricts actions. The service enforces the attempted-send budget. Never give another signer access to the sponsor wallet.

## Owner setup before deployment

1. Review PR 15 and the operations PR together. Ensure both reach main. Check the reviewed SHA and the empty pilot pin in apps/web/src/chain/pilot.mts. Keep the prior Vercel deployment available.
2. Generate a dedicated, empty, testnet-only EOA on a trusted host using a secure wallet generator. Keep its key out of the browser, GitHub, chat, shell history and Vercel. Record the public address. Use different deployer, player and sponsor accounts. The constructor fixes the sponsor permanently. Do not use the example addresses from dry runs.
3. In GitHub Settings → Secrets and variables → Actions, check repository secrets SEPOLIA_RPC_URL (Alchemy Ethereum Sepolia HTTPS), SEPOLIA_DEPLOYER_ADDRESS and ETHERSCAN_API_KEY. Add the repository **variable** SESSION_SPONSOR_ADDRESS with the checksummed public sponsor. No sponsor private key is needed for deployment.
4. In Settings → Environments create session-read and session-deploy. Limit both to main. Protect session-deploy with a required owner reviewer where available. Store SESSION_DEPLOYER_KEY only in that environment, matching the existing deployer. If protected environments are unavailable, keep this secret absent until explicit approval and remove it immediately afterward. Limit workflow write access to trusted operators. Never put these values in workflow inputs.
5. In Actions → Session engine Sepolia, select main and preflight. This sends no transaction. Record the predicted address, actual sponsor, fee ceiling, chain block and balance. A sponsor may be unfunded for preflight. Check the wallet independently. Ensure the RPC supports fee suggestions, estimation and archive reads.

## Only after explicit deployment approval

Use deploy on reviewed main, entering the full commit SHA and the string formed by joining the checksummed predicted engine address, checksummed sponsor address and 200000000000000 with @ signs, no spaces. Approve the protected job only after matching these values. It refreshes the quote, verifies the signer, rejects pending nonces and occupied addresses and waits for two confirmations. A changed nonce invalidates the previous approval string.

Save the transaction hash immediately. If interrupted check the predicted address, sender nonce and Etherscan before any further action. Never retry a deployment to fix source verification. Select verify with the existing engine address. It checks runtime, sponsor, protocol and level cap, then submits standard JSON with the encoded constructor to Etherscan. Preserve chain ID, creation block, receipt, hash, runtime hash, ABI, sponsor, reviewed SHA and verification link in the pilot review. No explorer key or deployment key belongs on the relay.

## Single persistent host

Prefer an existing Linux VM with durable local storage, Node 24 installed at /usr/bin/node, systemd, Caddy and a DNS name pointing at it. No managed database is needed. Do not use temporary build workers, Vercel functions, auto-scaling clones or an ephemeral disk. If provisioning a new paid VM, agree on cost first. Keep the instance patched. Limit incoming traffic to HTTPS, ACME HTTP and administrative SSH from trusted addresses.

As a non-root builder place a clean checkout of the reviewed commit at /opt/kairo. Run npm ci --include=dev and npm run compile -w chain there. Make the checkout readable and non-writable by the dedicated service user. Confirm the compiled runtime matches the verified release. Set up the service once on a new host with the following commands as administrator.

```sh
cd /opt/kairo
useradd --system --user-group --no-create-home --shell /usr/sbin/nologin kairo
install -d -m 700 /etc/kairo
install -d -m 700 -o kairo -g kairo /var/lib/kairo-session
install -m 600 ops/session/.env.example /etc/kairo/session.env
install -m 644 ops/session/kairo-session.service /etc/systemd/system/
systemctl daemon-reload
```

Edit /etc/kairo/session.env securely on the host. Set SESSION_ENGINE to verified V2, SESSION_PLAYER to the single pilot player's address, SESSION_ORIGIN to the exact HTTPS pilot origin without a trailing slash, SEPOLIA_RPC_URL to a restricted server endpoint, and SESSION_SPONSOR_KEY to the dedicated EOA key. Leave SESSION_RELAY_ENABLED disabled. Never print the file or enable debug tracing.

Create /var/lib/kairo-session/identity once with a single line containing engine@sponsor@player using the three public addresses. Set mode 0600 and owner kairo. The service checks its identity against this file, its signing address and the onchain sponsor. Never overwrite the identity, reset reservations or restore an older volume. Protect backups. Missing or corrupt records require manual reconciliation and a stopped service.

For the Caddy configuration substitute the actual relay hostname for the host token in ops/session/Caddyfile and add the site to the existing configuration. Validate with caddy validate --config /etc/caddy/Caddyfile and reload Caddy. Do not enable access body logging. Use edge IP rate limits when available. The service binds loopback only, validates exact origin, allows 20 POST attempts per minute, processes one request at a time and limits request bodies. The real authorization check is simulation of play against the current engine including the grant signature, expiry, encrypted proofs and nonce. CORS alone does not authenticate a caller.

Only after approval for the five actions, set SESSION_RELAY_ENABLED to approved-sepolia and run systemctl enable --now kairo-session. Check OPTIONS /session from the authorized origin for HTTP 204 and reject another origin. No test POST is necessary before entering the game. The ledger holds a synced exclusive player-nonce file with the signed transaction hash before broadcast. After two confirmations a separate .receipt file records block and hash, success or revert, gas and wei paid. An ambiguous slot is consumed even on timeout. Reconciliation runs on startup and every 30 seconds. Pause on missing receipts, reorgs, unexpected signer activity or budget discrepancies. Never resend automatically.

## Isolated pilot and rollback

Create an isolated Vercel preview branch off reviewed main. Pin the verified engine address, runtimeHash, blockNumber, sponsor and HTTPS endpoint ending in /session in the preview copy of pilot.mts only. Keep the default-off regression test on main. On the preview branch replace its default-off assertion with explicit equality to the reviewed manifest. Use a stable preview alias and allow that exact browser origin in Reown and SESSION_ORIGIN. Preserve Node 24, npm ci --include=dev from the workspace root, the existing apps/web Next build, public Reown ID and COOP/COEP headers. No new production Vercel variables are needed.

Use a fresh V2 player and approve no more than the agreed trial. Record both wallet transactions, five sponsored receipts and exactly which signatures were requested. Verify an owner-bound encrypted trap and guardian input, both personal scanner decryptions, the player-chosen encrypted shrine, provisional cargo, session invalidation, owner extraction and permanent inventory after reload. Check unauthorized private reads and wrong-account extraction fail via read-only tests. Confirm no wallet handoff between entry and extraction after the initial private read. Test a real phone. Never log input proofs, reusable credentials, read signatures, hidden state or private report values. Stop on unexpected prompts, delays, denial or mismatch.

Only consider a separate production activation PR after the complete live evidence passes review and a wider sponsorship policy exists. This pilot is restricted to one address and its first run. For rollback stop the service with systemctl disable --now kairo-session, disable the flag, preserve the ledger, remove the preview and keep or restore the V1 Vercel deployment. Let grants expire or separately approve owner revocation. Stopping the service does not cancel signed transactions.

If the six-hour window closes before these checks pass, submit V1 with the Phase 2B and 2C receipts, existing production URL and playtest gallery. Describe V2 as a disabled experiment.
