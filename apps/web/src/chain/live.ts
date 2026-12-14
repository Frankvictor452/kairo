import {
  pilotFees,
  pilot,
  sessionKey,
  sessionAbi,
  submitStep,
} from "./session.mts";
import { contract, bounded, verifiedClient, verifyRuntime } from "./engine.mts";
import { selectWallet } from "./connect";
import { ConnectionError, type Choice } from "./wallet.mts";
import {
  custom,
  decodeFunctionData,
  createWalletClient,
  parseAbi,
  toHex,
  zeroHash,
  getAddress,
  type Address,
  type Hex,
} from "viem";
import { sepolia } from "viem/chains";
import { journal, reconcile } from "./journal.mts";

import meta from "./sepolia.json";
import {
  fresh,
  check,
  actions,
  input,
  matches,
  personal,
  signal,
  type Profile,
} from "../game/rules.mts";
type SDK = typeof import("@zama-fhe/relayer-sdk/bundle");

let loaded: Promise<SDK> | undefined;
function load() {
  return (loaded ??= bounded(
    new Promise<SDK>((resolve, reject) => {
      const script = document.createElement("script");
      script.type = "module";
      script.src = "/load-sdk.js";
      script.onload = () =>
        resolve((window as unknown as Window & { kairoSDK: SDK }).kairoSDK);
      script.onerror = reject;
      document.head.append(script);
    }).then(async (sdk) => {
      await sdk.initSDK({ thread: 2 });
      return sdk;
    }),
    30000,
    "Zama files did not load. Check your connection and retry.",
  ).catch((e) => {
    loaded = undefined;
    throw e;
  }));
}
const { address, abi } = contract;
const aclAbi = parseAbi([
  "function persistAllowed(bytes32,address) view returns (bool)",
  "function isAllowedForDecryption(bytes32) view returns (bool)",
]);
type Status = readonly [bigint, number, number];
export async function open(
  notify: (s: string) => void,
  reset: () => void,
  choice: Choice,
  restore: boolean,
  pair: (uri: string) => void,
) {
  let pairing = true;
  const { provider, account, end, current } = await bounded(
    selectWallet(choice, restore, (u) => {
      if (pairing) pair(u);
    }),
    restore ? 20000 : 180000,
    "Wallet connection timed out. Reconnect your wallet.",
  ).finally(() => {
    pairing = false;
    pair("");
  });
  const wallet = createWalletClient({
    account,
    chain: sepolia,
    transport: custom(provider, { retryCount: 0 }),
  });
  let grantKey: ReturnType<typeof sessionKey> | undefined;
  let active = true;
  function invalidate() {
    if (!active) return;
    grantKey = undefined;
    active = false;
    reset();
  }
  function chainChanged(value: string) {
    if (Number(value) !== meta.chainId) invalidate();
  }
  function accountsChanged(accounts: string[]) {
    if (accounts[0]?.toLowerCase() !== account.toLowerCase()) invalidate();
  }
  provider.on("disconnect", invalidate);
  provider.on("accountsChanged", accountsChanged);
  provider.on("chainChanged", chainChanged);
  async function disconnect() {
    grantKey = undefined;
    active = false;
    provider.removeListener("disconnect", invalidate);
    provider.removeListener("accountsChanged", accountsChanged);
    provider.removeListener("chainChanged", chainChanged);
    await bounded(end(), 8000, "Wallet did not confirm disconnect.").catch(
      () => {},
    );
  }
  async function checkWallet(switchIfNeeded = false) {
    const chainId = await bounded(
      wallet.getChainId(),
      8000,
      "Wallet network check timed out. Reopen the wallet and retry.",
    );
    if (chainId !== meta.chainId && switchIfNeeded) {
      notify("Switch to Ethereum Sepolia");
      await bounded(
        wallet.switchChain({ id: sepolia.id }),
        60000,
        "Network switch timed out. Select Sepolia in your wallet and retry.",
      );
    }
    const [actual, addresses] = await bounded(
      Promise.all([wallet.getChainId(), wallet.getAddresses()]),
      8000,
      "Wallet did not respond. Reopen it and retry.",
    );
    if (actual !== meta.chainId)
      throw new ConnectionError(
        "Select Ethereum Sepolia (11155111) in your wallet, then retry.",
      );
    if (!active || !current() || addresses[0] !== account)
      throw new ConnectionError(
        "Wallet account changed. Disconnect and reconnect.",
      );
  }
  async function initialize() {
    notify("Checking wallet and Sepolia network");
    await checkWallet(true);
    const { rpc, url } = await verifiedClient(notify);
    const game = { address, abi, account };
    const status = (blockNumber?: bigint) =>
      rpc.readContract({
        ...game,
        functionName: "status",
        blockNumber,
      }) as Promise<Status>;
    async function verify() {
      await checkWallet();
      await verifyRuntime(rpc);
    }
    notify("Initializing Zama SDK");
    const sdk = await bounded(
      load().then((lib) =>
        lib.createInstance({ ...lib.SepoliaConfig, network: url }),
      ),
      45000,
      "Zama startup timed out. Check your connection and retry.",
    ).catch((e) => {
      if (e instanceof ConnectionError) throw e;
      throw new ConnectionError(
        "Zama startup failed. Check browser isolation and relayer access, then retry.",
      );
    });
    const lib = await load();
    await checkWallet();
    const keys = sdk.generateKeypair();
    let start = 0,
      signature: Hex | undefined;
    async function decrypt(handles: Hex[]) {
      for (const handle of handles) {
        const acl = {
          address: lib.SepoliaConfig.aclContractAddress as Address,
          abi: aclAbi,
        };
        check(
          handle !== zeroHash &&
            (await rpc.readContract({
              ...acl,
              functionName: "persistAllowed",
              args: [handle, account],
            })) &&
            !(await rpc.readContract({
              ...acl,
              functionName: "isAllowedForDecryption",
              args: [handle],
            })),
        );
      }
      if (!signature || Date.now() / 1000 - start > 86000) {
        start = Math.floor(Date.now() / 1000) - 60;
        const { domain, types, message } = sdk.createEIP712(
          keys.publicKey,
          [address],
          start,
          1,
        );
        check(
          domain.name === "Decryption" &&
            String(domain.version) === "1" &&
            Number(domain.chainId) === meta.chainId &&
            getAddress(domain.verifyingContract) ===
              getAddress("0x5D8BD78e2ea6bbE41f26dFe9fdaEAa349e077478"),
        );
        notify("Sign private read • no gas");
        check(active);
        signature = await bounded(
          wallet.signTypedData({
            domain: {
              ...domain,
              chainId: meta.chainId,
              verifyingContract: getAddress(domain.verifyingContract),
            },
            types: {
              UserDecryptRequestVerification: [
                ...types.UserDecryptRequestVerification,
              ],
            },
            primaryType: "UserDecryptRequestVerification",
            message: {
              ...message,
              startTimestamp: BigInt(message.startTimestamp),
              durationDays: BigInt(message.durationDays),
            },
          }),
          120000,
          "Read signature timed out. Check the wallet and retry.",
        );
      }
      notify("Deciphering your report");
      check(active);
      const result = await bounded(
        sdk.userDecrypt(
          handles.map((handle) => ({ handle, contractAddress: address })),
          keys.privateKey,
          keys.publicKey,
          signature,
          [address],
          account,
          start,
          1,
        ),
        45000,
        "Decryption timed out. Check your connection and retry.",
      );
      return handles.map((h) => result[h]);
    }
    const key = "kairo:" + address + account;
    const ledger = journal(localStorage, key);
    const report = (blockNumber: bigint) =>
      rpc.readContract({
        ...game,
        functionName: "report",
        blockNumber,
      }) as Promise<Hex[]>;
    async function receipt(hash: Hex) {
      notify(pilot ? "Confirming your trail" : "Awaiting two confirmations");
      const r = await rpc.waitForTransactionReceipt({
        hash,
        confirmations: 2,
        timeout: 180000,
        onReplaced: ({ transactionReceipt: t }) =>
          ledger.record(t.transactionHash),
      });
      check(
        (await rpc.getBlock({ blockNumber: r.blockNumber })).hash ===
          r.blockHash,
      );
      if (
        r.status !== "success" ||
        (r.from.toLowerCase() !== account.toLowerCase() &&
          r.from.toLowerCase() !== pilot?.sponsor.toLowerCase()) ||
        r.to?.toLowerCase() !== address.toLowerCase()
      ) {
        ledger.release(r.transactionHash);
        throw Error();
      }
      if (pilot && r.from.toLowerCase() === pilot.sponsor.toLowerCase()) {
        const tx = await rpc.getTransaction({ hash: r.transactionHash });
        const call = decodeFunctionData({ abi: sessionAbi, data: tx.input });
        if (
          call.functionName !== "play" ||
          getAddress(call.args[0]) !== account
        ) {
          ledger.release(r.transactionHash);
          throw new ConnectionError(
            "Sponsor receipt mismatch. Refresh the trail.",
          );
        }
      }
      return r;
    }
    async function read(previous?: Profile): Promise<Profile> {
      await verify();
      notify(pilot ? "Checking your trail" : "Reading confirmed player state");
      const pending = ledger.pending();
      const confirmed = pending ? await receipt(pending) : null;
      const block = confirmed?.blockNumber ?? (await rpc.getBlockNumber()) - 1n;
      const state = reconcile(
        await status(block),
        await status(),
        pilot && previous?.room === 0 ? { ...previous, room: 1 } : previous,
      );
      const { nonce, runs, room } = state;
      if (!room) {
        check(!pending);
        return fresh;
      }
      if (room === 5) localStorage.setItem(key + ":west", String(block));
      const h = await report(block);
      const values = await decrypt([
        h[0],
        h[1],
        h[2],
        h[3],
        h[5],
        ...([5, 6].includes(room) ? [h[4]] : []),
      ]);
      const p: Profile = { ...state, ...personal(values) };
      if (room === 5) p.west = signal(values[5]);
      if (room === 6) {
        p.east = signal(values[5]);
        let b = BigInt(localStorage.getItem(key + ":west") || 0);
        // Recover the final West block on a new device via historical public nonces.
        if (
          !b ||
          !matches({ room: 5, nonce: nonce - 1n, runs }, await status(b))
        ) {
          let lo = BigInt(pilot?.blockNumber ?? meta.blockNumber),
            hi = block;
          while (hi - lo > 1n) {
            const mid = (lo + hi) / 2n;
            if ((await status(mid))[0] < nonce) lo = mid;
            else hi = mid;
          }
          b = lo;
        }
        check(
          b > 0n &&
            matches({ room: 5, nonce: nonce - 1n, runs }, await status(b)),
        );
        p.west = signal((await decrypt([(await report(b))[4]]))[0]);
        input(p, 0);
      }
      check(active && matches(state, await status()));
      ledger.release(confirmed?.transactionHash ?? null);
      return p;
    }
    async function act(
      p: Profile,
      c?: number,
      control?: "resume" | "revoke" | "manual",
    ) {
      let args: unknown[] = control && control !== "manual" ? [] : input(p, c);
      let handle: Hex = zeroHash,
        proof: Hex = "0x";
      if (control) check(pilot && p.room >= 2 && p.room <= 6);

      check(!ledger.pending() && matches(p, await status()));
      if (c !== undefined) {
        notify("Encrypting your choice");
        const data = await sdk
          .createEncryptedInput(address, account)
          .add8(c)
          .encrypt();
        handle = toHex(data.handles[0]);
        proof = toHex(data.inputProof);
        args.push(handle, proof);
      }
      let functionName: string = actions[p.room];
      if (pilot) {
        if (p.room < 2 || control === "resume") {
          const entering = p.room < 2;
          notify("Establishing confidential session");
          grantKey = sessionKey(address, account, p.runs + Number(entering));
          functionName = entering ? "enter" : "resume";
          args = [p.nonce, grantKey.address];
        } else if (control === "revoke") {
          functionName = "revoke";
          args = [];
        } else if (control === "manual") {
          functionName = "manual";
          args = [p.nonce, handle, proof];
        } else if (p.room === 7) notify("Finalizing extraction");
        else {
          if (!grantKey)
            throw new ConnectionError(
              "Session key unavailable. Pause to renew or take a manual step.",
            );
          notify(
            p.room === 3
              ? "Facing the guardian"
              : p.room === 6
                ? "Searching shrine"
                : p.room === 2
                  ? "Crossing the thorns"
                  : "Scanner processing",
          );
          await verify();
          const grant = await rpc.readContract({
            address,
            abi: sessionAbi,
            functionName: "sessions",
            args: [account],
          });
          const step = await grantKey.step(
            p,
            grant,
            (await rpc.getBlock()).timestamp,
            handle,
            proof,
          );
          check(
            matches(p, await status()) &&
              !ledger.pending() &&
              active &&
              current(),
          );
          const hash = await submitStep(pilot.endpoint, step);
          ledger.record(hash);
          const result = await read(p);
          if (result.room === 7) grantKey = undefined;
          return result;
        }
      }
      const call = { ...game, functionName, args };
      notify("Checking fees and route");
      await verify();
      const gas = ((await rpc.estimateContractGas(call)) * 12n + 9n) / 10n;
      const { maxFeePerGas, maxPriorityFeePerGas } = pilot
        ? pilotFees(
            gas,
            (await rpc.getBlock()).baseFeePerGas,
            await rpc.estimateMaxPriorityFeePerGas(),
          )
        : await rpc.estimateFeesPerGas();
      check(
        gas * maxFeePerGas <= (await rpc.getBalance({ address: account })) &&
          matches(p, await status()) &&
          !ledger.pending() &&
          active,
      );
      notify(
        pilot
          ? "Check wallet maximum · 0.0001 ETH per request"
          : "Approve in your wallet",
      );
      const hash = await wallet.writeContract({
        ...call,
        gas,
        maxFeePerGas,
        maxPriorityFeePerGas,
      });
      ledger.record(hash);
      if (control === "revoke" || control === "manual") grantKey = undefined;
      return read(control && control !== "manual" ? undefined : p);
    }
    return {
      account,
      act: (p: Profile, c?: number, control?: "resume" | "revoke" | "manual") =>
        ledger.guard(p, status, () => act(p, c, control)),
      read,
    };
  }
  return { account, initialize, checkWallet, disconnect };
}
