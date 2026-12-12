export const PLAYER_CAP = 1_000_000_000_000_000n;
export const steps = ["register", "startRun", "crossTrap"] as const;

// Reserve maximum possible cost, never refund unused gas to this run.
export function playerBudget(
  balance: bigint,
  itinerary: readonly string[] = steps,
) {
  let remaining = balance < PLAYER_CAP ? balance : PLAYER_CAP;
  let index = 0;
  return (action: string, estimate: bigint, fee: bigint, tip: bigint) => {
    if (index >= itinerary.length || itinerary[index] !== action)
      throw new Error("Unexpected player action");
    if (estimate <= 0n || fee <= 0n || tip < 0n || tip > fee)
      throw new Error("Invalid quote");
    const gasLimit = (estimate * 120n + 99n) / 100n;
    const ceiling = gasLimit * fee;
    if (ceiling > remaining) throw new Error("Player budget exceeded");
    remaining -= ceiling;
    index++;
    return {
      gasLimit,
      maxFeePerGas: fee,
      maxPriorityFeePerGas: tip,
      type: 2,
      chainId: 11155111n,
      value: 0n,
    };
  };
}
