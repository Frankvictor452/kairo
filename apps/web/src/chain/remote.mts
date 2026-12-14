import type UniversalProvider from "@walletconnect/universal-provider";
import type { EIP1193Provider } from "viem";
import { ConnectionError, links, supportsGame } from "./wallet.mts";
const chain = "eip155:11155111";
type Relay = Pick<
  UniversalProvider,
  | "request"
  | "connect"
  | "disconnect"
  | "on"
  | "removeListener"
  | "setDefaultChain"
  | "session"
>;
export async function authorize(
  wc: Relay,
  restore: boolean,
  pair: (uri: string) => void,
): Promise<EIP1193Provider> {
  if (!wc.session) {
    if (restore) throw new ConnectionError("Wallet session expired.");
    const display = (value: string) => pair(links(value).other);
    wc.on("display_uri", display);
    try {
      await wc.connect({
        namespaces: {
          eip155: {
            chains: [chain],
            methods: [
              "personal_sign",
              "eth_signTypedData_v4",
              "eth_sendTransaction",
            ],
            events: ["accountsChanged", "chainChanged"],
          },
        },
      });
    } finally {
      wc.removeListener("display_uri", display);
      pair("");
    }
  }
  const session = wc.session;
  if (
    !session ||
    session.expiry <= Date.now() / 1000 ||
    !Object.values(session.namespaces).some(
      (n) =>
        n.accounts.some((a) => a.startsWith(chain + ":")) &&
        supportsGame(n.methods),
    )
  ) {
    if (session) await wc.disconnect().catch(() => {});
    throw new ConnectionError(
      "Approve Sepolia, EIP-712 signing and transactions in a compatible wallet.",
    );
  }
  wc.setDefaultChain(chain);
  // Universal Provider returns a numeric chain id. Normalize to EIP-1193 hex.
  // Route both wallet and SDK reads explicitly to the approved Sepolia namespace.
  return {
    request: async (args: { method: string; params?: object }) => {
      if (wc.session?.topic !== session.topic)
        throw new ConnectionError("Session changed. Reconnect.");
      const value = await wc.request(args, chain);
      return args.method === "eth_chainId"
        ? "0x" + Number(value).toString(16)
        : value;
    },
    on: wc.on.bind(wc),
    removeListener: wc.removeListener.bind(wc),
  } as EIP1193Provider;
}
