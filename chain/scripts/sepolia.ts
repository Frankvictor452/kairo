import { checkBudget } from "./budget";
import { artifacts, ethers, network } from "hardhat";
import { setTimeout as delay } from "node:timers/promises";

const name = "ConfidentialRelicEngine";
const id = "11155111";
const hosts = [
  "0xf0Ffdc93b7E186bC2f8CB3dAA75D86d1930A433D",
  "0x92C920834Ec8941d2C77D188936E1f7A6f49c127",
  "0xbE0E383937d564D7FF0BC3b46c51f0bF8d5C311A",
  "0xBBC1fFCdc7C316aAAd72E807D9b0272BE8F84DA0",
  "0xa10998783c8CF88D886Bc30307e631D6686F0A22",
];
function required(key: string) {
  const value = process.env[key];
  if (!value) throw new Error("Missing " + key);
  return value;
}

async function explorer(fields: Record<string, string>) {
  const url = new URL("https://api.etherscan.io/v2/api");
  url.searchParams.set("chainid", id);
  const submit = fields.action === "verifysourcecode";
  const params = new URLSearchParams({
    module: "contract",
    apikey: required("ETHERSCAN_API_KEY"),
    ...fields,
  });
  if (!submit) params.forEach((v, k) => url.searchParams.set(k, v));
  const response = await fetch(url, {
    method: submit ? "POST" : "GET",
    redirect: "error",
    signal: AbortSignal.timeout(30000),
    body: submit ? params : undefined,
  });
  if (!response.ok) throw new Error("Explorer unavailable");
  return (await response.json()) as { status: string; result: string };
}

async function main() {
  const mode = process.env.CRE_MODE;
  const provider = ethers.provider;
  if (
    network.name !== "sepolia" ||
    (await provider.getNetwork()).chainId !== BigInt(id)
  )
    throw new Error("Wrong network");
  for (const host of hosts)
    if ((await provider.getCode(host)) === "0x")
      throw new Error("Missing Zama dependency");
  const artifact = await artifacts.readArtifact(name);
  let address: string;
  if (mode === "preflight" || mode === "deploy") {
    const from = ethers.getAddress(required("SEPOLIA_DEPLOYER_ADDRESS"));
    if (from === ethers.ZeroAddress) throw new Error("Invalid deployer");
    const [balance, estimate, fees, block] = await Promise.all([
      provider.getBalance(from, "pending"),
      provider.estimateGas({ from, data: artifact.bytecode }),
      provider.getFeeData(),
      provider.getBlockNumber(),
    ]);
    const gasLimit = (estimate * 120n + 99n) / 100n;
    const { maxFeePerGas, maxPriorityFeePerGas } = fees;
    if (!maxFeePerGas || maxPriorityFeePerGas === null)
      throw new Error("No EIP-1559 quote");
    const budget = gasLimit * maxFeePerGas;
    console.log(
      "Sepolia block",
      block,
      "balance ETH",
      ethers.formatEther(balance),
    );
    console.log(
      "Estimated deployment gas",
      estimate.toString(),
      "limit",
      gasLimit.toString(),
    );
    console.log(
      "Maximum deployment ETH at quoted fee cap",
      ethers.formatEther(budget),
    );
    if (balance < budget) {
      console.error("Insufficient test ETH for quoted cap.");
      throw new Error("Underfunded");
    }
    checkBudget(gasLimit, maxFeePerGas, maxPriorityFeePerGas, balance);
    if (mode === "preflight") return;
    if (
      process.env.GITHUB_RUN_ATTEMPT &&
      process.env.GITHUB_RUN_ATTEMPT !== "1"
    )
      throw new Error("Reconcile previous run before deployment");
    if (process.env.CRE_APPROVAL !== "deploy-sepolia")
      throw new Error("Deployment approval required");

    // No signer in Hardhat config or in the verification path.
    const signer = new ethers.Wallet(
      required("SEPOLIA_DEPLOYER_KEY"),
      provider,
    );
    if (
      signer.address !== ethers.getAddress(required("SEPOLIA_DEPLOYER_ADDRESS"))
    )
      throw new Error("Unexpected signer");
    console.log(
      "Signer matches configured deployer. Adjusted fee ceiling within 0.01 ETH.",
    );
    const nonce = await provider.getTransactionCount(from, "latest");
    if (nonce !== (await provider.getTransactionCount(from, "pending")))
      throw new Error("Pending transaction");
    const predicted = ethers.getCreateAddress({ from, nonce });
    if ((await provider.getCode(predicted)) !== "0x")
      throw new Error("Address occupied");
    const factory = new ethers.ContractFactory(
      artifact.abi,
      artifact.bytecode,
      signer,
    );
    const instance = await factory.deploy({
      nonce,
      chainId: 11155111n,
      type: 2,
      value: 0n,
      gasLimit,
      maxFeePerGas,
      maxPriorityFeePerGas,
    });
    const tx = instance.deploymentTransaction();
    if (!tx) throw new Error("Missing deployment transaction");
    console.log("Submitted deployment", tx.hash);
    const receipt = await tx.wait(2);
    if (receipt?.status !== 1) throw new Error("Unconfirmed deployment");
    address = await instance.getAddress();
    if (address !== predicted || receipt.contractAddress !== address)
      throw new Error("Address mismatch");
    console.log("Mined at", address);
    console.log(
      "Deployment block",
      receipt.blockNumber,
      "gas used",
      receipt.gasUsed.toString(),
      "fee wei",
      receipt.fee.toString(),
    );
    console.log("Remaining wei", (await provider.getBalance(from)).toString());
  } else if (mode === "verify") {
    address = ethers.getAddress(required("CRE_ADDRESS"));
  } else throw new Error("Missing mode");
  const code = await provider.getCode(address);
  if (code !== artifact.deployedBytecode || code === "0x")
    throw new Error("Runtime mismatch");
  const engine = new ethers.Contract(address, artifact.abi, provider);
  if (
    (await engine.confidentialProtocolId()) !== 10001n ||
    (await engine.LEVEL_LIMIT()) !== 500n
  )
    throw new Error("Unexpected config");
  console.log("Runtime matches", address, ethers.keccak256(code));
  if (mode === "deploy") return;
  const qualified = artifact.sourceName + ":" + name;
  const build = await artifacts.getBuildInfo(qualified);
  if (!build) throw new Error("Missing build info");
  const request = await explorer({
    action: "verifysourcecode",
    contractaddress: address,
    contractname: qualified,
    sourceCode: JSON.stringify(build.input),
    codeformat: "solidity-standard-json-input",
    compilerversion: "v" + build.solcLongVersion,
  });
  if (request.status !== "1") throw new Error("Submission failed");
  for (let i = 0; i < 12; i++) {
    await delay(5000);
    const check = await explorer({
      action: "checkverifystatus",
      guid: request.result,
    });
    if (check.status === "1" && check.result === "Pass - Verified") {
      console.log("Explorer verified", address);
      return;
    }
    if (!/pending/i.test(check.result)) break;
  }
  throw new Error("Verification not confirmed");
}

main().catch(() => {
  // Provider and explorer errors may include endpoints or request bodies.
  console.error(
    "Sepolia operation failed. Check network, host addresses, environment and explorer status before retrying.",
  );
  process.exitCode = 1;
});
