import assert from "node:assert/strict";

export const deployCap = 200000000000000n;
export function sessionQuote(estimate: bigint, base: bigint, tip: bigint) {
  assert(estimate > 0n && base > 0n && tip >= 0n);
  const gasLimit = (estimate * 120n + 99n) / 100n;
  const maxPriorityFeePerGas = tip > 1000000n ? tip : 1000000n;
  const maxFeePerGas = base * 2n + maxPriorityFeePerGas;
  const budget = gasLimit * maxFeePerGas;
  assert(gasLimit <= 16777216n && budget <= deployCap);
  return { gasLimit, maxFeePerGas, maxPriorityFeePerGas, budget };
}
