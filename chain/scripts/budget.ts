// Sepolia deployment is a zero-value EIP-1559 contract creation.
export const MAX_WEI = 10_000_000_000_000_000n;
export function checkBudget(
  gasLimit: bigint,
  maxFee: bigint,
  tip: bigint,
  balance: bigint,
) {
  if (gasLimit <= 0n || maxFee <= 0n || tip < 0n || tip > maxFee)
    throw new Error("Invalid quote");
  const budget = gasLimit * maxFee;
  if (budget > MAX_WEI) throw new Error("Deployment exceeds 0.01 ETH");
  if (budget > balance) throw new Error("Insufficient funds");
  return budget;
}
