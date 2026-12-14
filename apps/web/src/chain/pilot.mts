import type { Address, Hex } from "viem";
// Only replace this empty pin after owner-approved deployment and runtime review.
export function sessionDeployment():
  | {
      address: Address;
      runtimeHash: Hex;
      blockNumber: number;
      sponsor: Address;
      endpoint: string;
    }
  | undefined {
  return undefined;
}
export const pilot = sessionDeployment();
