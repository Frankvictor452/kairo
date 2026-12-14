import {
  getAddress,
  keccak256,
  parseAbi,
  parseSignature,
  zeroHash,
  type Address,
  type Hex,
} from "viem";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { check, type Profile } from "../game/rules.mts";
import { ConnectionError } from "./wallet.mts";

export { pilot } from "./pilot.mts";
export const sessionAbi = parseAbi([
  "function sponsor() view returns(address)",
  "function sessions(address) view returns(address,uint64,uint64)",
  "function enter(uint64,address)",
  "function resume(uint64,address)",
  "function revoke()",
  "function manual(uint64,bytes32,bytes)",
  "function play(address,uint64,bytes32,bytes,uint8,bytes32,bytes32)",
  "function extract(uint64)",
  "function status() view returns(uint64,uint8,uint8)",
  "function report() view returns(bytes32,bytes32,bytes32,bytes32,bytes32,bytes32)",
  "function confidentialProtocolId() view returns(uint256)",
  "function LEVEL_LIMIT() view returns(uint16)",
]);
export function sessionKey(engine: Address, player: Address, run: number) {
  const signer = privateKeyToAccount(generatePrivateKey());
  return {
    address: signer.address,
    async step(
      p: Profile,
      grant: readonly [Address, bigint, bigint],
      now: bigint,
      handle: Hex = zeroHash,
      proof: Hex = "0x",
    ) {
      const [key, expires, epoch] = grant;
      if (getAddress(key) !== signer.address || expires <= now + 60n)
        throw new ConnectionError(
          "Pause and renew the session or use a manual step.",
        );
      check(
        p.runs === run &&
          run >= 1 &&
          run <= 3 &&
          p.room >= 2 &&
          p.room <= 6 &&
          p.nonce === BigInt((run - 1) * 7 + p.room - 1),
      );
      const scan = p.room === 4 || p.room === 5;
      check((handle === zeroHash) === scan && (proof === "0x") === scan);
      const signature = await signer.signTypedData({
        domain: {
          name: "KAIRO",
          version: "2",
          chainId: 11155111,
          verifyingContract: engine,
        },
        types: {
          Step: [
            { name: "player", type: "address" },
            { name: "level", type: "uint8" },
            { name: "run", type: "uint8" },
            { name: "epoch", type: "uint64" },
            { name: "nonce", type: "uint64" },
            { name: "room", type: "uint8" },
            { name: "handle", type: "bytes32" },
            { name: "proofHash", type: "bytes32" },
          ],
        },
        primaryType: "Step",
        message: {
          player,
          level: 1,
          run,
          epoch,
          nonce: p.nonce,
          room: p.room,
          handle,
          proofHash: keccak256(proof),
        },
      });
      const { r, s, yParity } = parseSignature(signature);
      return {
        player,
        nonce: Number(p.nonce),
        handle,
        proof,
        v: 27 + Number(yParity),
        r,
        s,
      };
    },
  };
}
export async function submitStep(
  endpoint: string,
  step: Awaited<ReturnType<ReturnType<typeof sessionKey>["step"]>>,
): Promise<Hex> {
  try {
    check(new URL(endpoint).protocol === "https:");
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      redirect: "error",
      body: JSON.stringify(step),
      signal: AbortSignal.timeout(30000),
    });
    check(response.ok);
    const { hash } = await response.json();
    check(/^0x[a-f0-9]{64}$/i.test(hash));
    return hash;
  } catch {
    throw new ConnectionError(
      "Guide unavailable. Refresh your trail before retrying. Pause for manual recovery.",
    );
  }
}

// Pilot requests only. A wallet may edit fees, so still check its final display.
export function pilotFees(gas: bigint, base: bigint | null, tip: bigint) {
  if (!base || base < 0n || tip < 0n || gas <= 0n)
    throw new ConnectionError("Missing Sepolia fee quote.");
  const maxPriorityFeePerGas = tip > 1000000n ? tip : 1000000n;
  const maxFeePerGas = base * 2n + maxPriorityFeePerGas;
  if (gas * maxFeePerGas > 100000000000000n)
    throw new ConnectionError(
      "Fees exceed the pilot budget. Wait for lower gas.",
    );
  return { maxPriorityFeePerGas, maxFeePerGas };
}
