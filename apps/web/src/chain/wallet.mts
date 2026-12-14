export type Choice = "injected" | "remote";
export const home = "https://play-kairo.vercel.app/";
export const preference = "kairo.wallet.v1";
export function savedChoice(value: string | null): Choice | undefined {
  return value === "remote" || value === "injected" ? value : undefined;
}
export function links(uri: string) {
  if (!/^wc:[a-f0-9]{64}@2\?[^\s]+$/i.test(uri)) throw Error("Invalid pairing");
  const encoded = encodeURIComponent(uri);
  return {
    metamask: "https://link.metamask.io/wc?uri=" + encoded,
    trust: "https://link.trustwallet.com/wc?uri=" + encoded,
    other: uri,
  };
}
export function supportsGame(methods: readonly string[]) {
  return ["personal_sign", "eth_sendTransaction", "eth_signTypedData_v4"].every(
    (m) => methods.includes(m),
  );
}

export class ConnectionError extends Error {}
