import { artifacts, ethers, network } from "hardhat";
async function estimate() {
  if (network.name !== "hardhat") throw new Error("Local simulation only");
  const { bytecode } = await artifacts.readArtifact("ConfidentialRelicEngine");
  const [from] = await ethers.getSigners();
  const gas = await ethers.provider.estimateGas({
    from: from.address,
    data: bytecode,
  });
  console.log(
    "Local Hardhat deployment estimate (gas units only)",
    gas.toString(),
  );
}
void estimate();
