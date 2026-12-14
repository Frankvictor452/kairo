import { selectWallet } from "./connect";
import { ConnectionError, type Choice } from "./wallet.mts";
import {
  custom,
  createPublicClient,
  createWalletClient,
  keccak256,
  parseAbi,
  toHex,
  zeroHash,
  getAddress,
  type Address,
  type Hex,
} from "viem";
import { sepolia } from "viem/chains";
import { journal, reconcile } from "./journal.mts";
import abi from "./ConfidentialRelicEngine.abi.json";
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
  return (loaded ??= new Promise<SDK>((resolve, reject) => {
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
  }));
}
const address = getAddress(meta.address);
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
  const { provider, account, end } = await selectWallet(choice, restore, pair);
  const transport = custom(provider, { retryCount: 0 });
  const wallet = createWalletClient({ account, chain: sepolia, transport });
  const rpc = createPublicClient({ chain: sepolia, transport, cacheTime: 0 });
  if ((await rpc.getChainId()) !== meta.chainId) {
    notify("Switch to Ethereum Sepolia");
    await wallet.switchChain({ id: sepolia.id });
  }
  let active = true;
  function close() {
    active = false;
    provider.removeListener("disconnect", reset);
    provider.removeListener("accountsChanged", reset);
    provider.removeListener("chainChanged", reset);
  }
  provider.on("disconnect", reset);
  provider.on("accountsChanged", reset);
  provider.on("chainChanged", reset);
  const game = { address, abi, account };
  const status = (blockNumber?: bigint) =>
    rpc.readContract({
      ...game,
      functionName: "status",
      blockNumber,
    }) as Promise<Status>;
  async function verify() {
    check(
      active &&
        (await rpc.getChainId()) === meta.chainId &&
        getAddress((await wallet.getAddresses())[0]) === account,
    );
    const code = await rpc.getCode({ address });
    if (!code || keccak256(code) !== meta.runtimeHash)
      throw new ConnectionError(
        "Sepolia engine verification failed. Check the network and RPC.",
      );
    check(
      Number(
        await rpc.readContract({
          ...game,
          functionName: "confidentialProtocolId",
        }),
      ) === meta.protocolId &&
        Number(
          await rpc.readContract({ ...game, functionName: "LEVEL_LIMIT" }),
        ) === 500,
    );
  }
  try {
    notify("Checking Sepolia engine");
    await verify();
    notify("Loading Zama • preparing keys");
    const lib = await load();
    const sdk = await lib.createInstance({
      ...lib.SepoliaConfig,
      network: provider,
    });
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
        signature = await wallet.signTypedData({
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
        });
      }
      notify("Deciphering your report");
      check(active);
      const result = await sdk.userDecrypt(
        handles.map((handle) => ({ handle, contractAddress: address })),
        keys.privateKey,
        keys.publicKey,
        signature,
        [address],
        account,
        start,
        1,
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
      notify("Awaiting two confirmations");
      const r = await rpc.waitForTransactionReceipt({
        hash,
        confirmations: 2,
        onReplaced: ({ transactionReceipt: t }) =>
          ledger.record(t.transactionHash),
      });
      check(
        (await rpc.getBlock({ blockNumber: r.blockNumber })).hash ===
          r.blockHash,
      );
      if (
        r.status !== "success" ||
        r.from.toLowerCase() !== account.toLowerCase() ||
        r.to?.toLowerCase() !== address.toLowerCase()
      ) {
        ledger.release(r.transactionHash);
        throw Error();
      }
      return r;
    }
    async function read(previous?: Profile): Promise<Profile> {
      await verify();
      const pending = ledger.pending();
      const confirmed = pending ? await receipt(pending) : null;
      const block = confirmed?.blockNumber ?? (await rpc.getBlockNumber()) - 1n;
      const state = reconcile(await status(block), await status(), previous);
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
          let lo = BigInt(meta.blockNumber),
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
    async function act(p: Profile, c?: number) {
      const args: unknown[] = input(p, c);
      check(!ledger.pending() && matches(p, await status()));
      if (c !== undefined) {
        notify("Encrypting your choice");
        const data = await sdk
          .createEncryptedInput(address, account)
          .add8(c)
          .encrypt();
        args.push(toHex(data.handles[0]), toHex(data.inputProof));
      }
      const call = { ...game, functionName: actions[p.room], args };
      notify("Checking fees and route");
      await verify();
      const gas = ((await rpc.estimateContractGas(call)) * 12n + 9n) / 10n;
      const { maxFeePerGas, maxPriorityFeePerGas } =
        await rpc.estimateFeesPerGas();
      check(
        gas * maxFeePerGas <= (await rpc.getBalance({ address: account })) &&
          matches(p, await status()) &&
          !ledger.pending() &&
          active,
      );
      notify("Approve in your wallet");
      const hash = await wallet.writeContract({
        ...call,
        gas,
        maxFeePerGas,
        maxPriorityFeePerGas,
      });
      ledger.record(hash);
      return read(p);
    }
    return {
      account,
      act: (p: Profile, c?: number) => ledger.guard(p, status, () => act(p, c)),
      read,
      disconnect: async () => {
        close();
        await end();
      },
    };
  } catch (e) {
    close();
    if (choice === "remote" && !restore) await end().catch(() => {});
    throw e;
  }
}
