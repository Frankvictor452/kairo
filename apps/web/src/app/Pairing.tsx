import { QRCodeSVG } from "qrcode.react";
import { links } from "../chain/wallet.mts";
export default function Pairing({
  uri,
  cancel,
}: {
  uri: string;
  cancel: () => void;
}) {
  const target = links(uri);
  return (
    <div className="cover">
      <section
        role="dialog"
        aria-label="WalletConnect pairing"
        className="dialog pairing"
      >
        <QRCodeSVG
          value={uri}
          size={224}
          marginSize={4}
          title="Scan with your wallet"
        />
        <div>
          <small>WalletConnect · Sepolia</small>
          <h2>Approve connection</h2>
          <p>Scan the code or launch a wallet. Return here after approval.</p>
          <a href={target.metamask} target="_blank" rel="noopener noreferrer">
            MetaMask Mobile
          </a>
          <a href={target.trust} target="_blank" rel="noopener noreferrer">
            Trust Wallet
          </a>
          <a href={target.other} target="_blank" rel="noopener noreferrer">
            Other wallet
          </a>
          <button onClick={cancel}>Cancel</button>
        </div>
      </section>
    </div>
  );
}
