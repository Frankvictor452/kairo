import {
  type Abi,
  type Address,
  createPublicClient,
  http,
  getAddress,
  keccak256,
} from "viem";
import { sepolia } from "viem/chains";
import abi from "./ConfidentialRelicEngine.abi.json" with { type: "json" };
import meta from "./sepolia.json" with { type: "json" };
import { pilot, sessionAbi } from "./session.mts";
import { ConnectionError } from "./wallet.mts";

export async function bounded<T>(
  task: Promise<T>,
  ms: number,
  message: string,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      task,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ConnectionError(message)), ms);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
const endpoints = [
  "https://ethereum-sepolia-rpc.publicnode.com",
  "https://sepolia.drpc.org",
];
function client(url: string) {
  return createPublicClient({
    chain: sepolia,
    cacheTime: 0,
    transport: http(url, { timeout: 5500, retryCount: 0 }),
  });
}
class IdentityError extends ConnectionError {}
export const contract: { address: Address; abi: Abi } = pilot
  ? { address: getAddress(pilot.address), abi: sessionAbi }
  : { address: getAddress(meta.address), abi: abi as Abi };
export async function verifyRuntime(rpc: ReturnType<typeof client>) {
  if ((await rpc.getChainId()) !== meta.chainId)
    throw new IdentityError(
      "The RPC is not on Ethereum Sepolia. Retry verification.",
    );
  const code = await rpc.getCode({ address: contract.address });
  if (!code || keccak256(code) !== (pilot?.runtimeHash ?? meta.runtimeHash))
    throw new IdentityError(
      "Sepolia engine bytecode mismatch. Gameplay is blocked. Check the deployment.",
    );
  if (
    pilot &&
    getAddress(
      await rpc.readContract({
        address: contract.address,
        abi: sessionAbi,
        functionName: "sponsor",
      }),
    ) !== getAddress(pilot.sponsor)
  )
    throw new IdentityError("Unexpected session sponsor.");
  const [protocol, limit] = await Promise.all(
    ["confidentialProtocolId", "LEVEL_LIMIT"].map((functionName) =>
      rpc.readContract({ ...contract, functionName }),
    ),
  );
  if (Number(protocol) !== meta.protocolId || Number(limit) !== 500)
    throw new IdentityError(
      "Unexpected Zama protocol or level limit. Check the deployment.",
    );
}
export async function verifiedClient(notify: (s: string) => void) {
  for (const [i, url] of endpoints.entries()) {
    notify(
      i
        ? "Retrying engine on another Sepolia RPC"
        : "Verifying Sepolia contract",
    );
    const rpc = client(url);
    try {
      await bounded(verifyRuntime(rpc), 10500, "Sepolia request timed out.");
      return { rpc, url };
    } catch (e) {
      // Only network failures can move to another endpoint. Never accept a failed identity check.
      if (e instanceof IdentityError) throw e;
    }
  }
  throw new ConnectionError(
    "Sepolia RPCs did not respond. Check your internet connection or VPN, then retry.",
  );
}
