import { createConfig, http, injected } from "wagmi";
import { connect, disconnect, reconnect } from "wagmi/actions";
import { sepolia } from "viem/chains";
import { getAddress, type EIP1193Provider } from "viem";
import type UniversalProvider from "@walletconnect/universal-provider";
import { ConnectionError, home, type Choice } from "./wallet.mts";
import { authorize } from "./remote.mts";

let remote: Promise<UniversalProvider> | undefined;
async function initialize() {
  const projectId = process.env.NEXT_PUBLIC_REOWN_PROJECT_ID?.trim();
  if (!projectId)
    throw new ConnectionError(
      "WalletConnect needs a Reown project ID in this deployment.",
    );
  const { default: Provider } =
    await import("@walletconnect/universal-provider");
  return Provider.init({
    projectId,
    logger: "silent",
    telemetryEnabled: false,
    disableProviderPing: true,
    metadata: {
      name: "KAIRO",
      description: "500 stolen relics. One promise.",
      url: home,
      icons: [home + "icon.svg"],
    },
  });
}

export async function selectWallet(
  choice: Choice,
  restore: boolean,
  pair: (uri: string) => void,
) {
  const wc =
    choice === "remote"
      ? await (remote ??= initialize().catch((e) => {
          remote = undefined;
          throw e;
        }))
      : undefined;
  const factory = wc
    ? injected({
        target: {
          id: "walletConnect",
          name: "WalletConnect",
          provider: await authorize(wc, restore, pair),
        },
        shimDisconnect: false,
      })
    : injected();
  const config = createConfig({
    chains: [sepolia],
    connectors: [factory],
    transports: { [sepolia.id]: http() },
    multiInjectedProviderDiscovery: false,
  });
  const connector = config.connectors[0];
  const session = restore
    ? (await reconnect(config, { connectors: [connector] }))[0]
    : await connect(config, { connector });
  if (!session?.accounts.length)
    throw new ConnectionError("Session expired. Connect your wallet again.");
  const provider = (await connector.getProvider()) as EIP1193Provider;
  if (!provider)
    throw new ConnectionError(
      "No wallet found. Choose WalletConnect on a phone.",
    );
  async function end() {
    try {
      await disconnect(config, { connector });
    } finally {
      if (wc?.session) await wc.disconnect();
    }
  }
  return { provider, account: getAddress(session.accounts[0]), end };
}
