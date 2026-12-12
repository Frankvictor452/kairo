import assert from "node:assert/strict";
import { artifacts, network, ethers } from "hardhat";
describe("Development boundary", () => {
  it("runs on the ephemeral chain", async () => {
    assert.equal(network.name, "hardhat");
    assert.equal((await ethers.provider.getNetwork()).chainId, 31337n);
  });
  it("keeps the configuration base abstract", async () => {
    const artifact = await artifacts.readArtifact("KairoBase");
    assert.equal(artifact.bytecode, "0x");
    assert.ok(artifact.abi.some((item) => item.name === "LEVEL_LIMIT"));
  });
});
