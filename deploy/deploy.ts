import type { DeployFunction } from "hardhat-deploy/types";
import type { HardhatRuntimeEnvironment } from "hardhat/types";

const func: DeployFunction = async function (hre: HardhatRuntimeEnvironment) {
  const { deployments, getNamedAccounts } = hre;
  const { deploy, log } = deployments;
  const { deployer } = await getNamedAccounts();

  const usdc = await deploy("ConfidentialUSDC", {
    from: deployer,
    args: [],
    log: true,
  });

  const disperse = await deploy("PrivateDisperse", {
    from: deployer,
    args: [],
    log: true,
  });

  log(`ConfidentialUSDC: ${usdc.address}`);
  log(`PrivateDisperse:  ${disperse.address}`);
};

export default func;
func.tags = ["PrivateDisperse"];
