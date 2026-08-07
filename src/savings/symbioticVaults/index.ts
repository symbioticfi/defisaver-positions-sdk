import { Client } from 'viem';
import { assetAmountInEth } from '@defisaver/tokens';
import { getViemProvider } from '../../services/viem';
import { SavingsVaultData, SymbioticQueueState, SymbioticVault } from '../../types';
import { EthAddress, EthereumProvider, NetworkNumber } from '../../types/common';
import * as symbioticVaultsOptions from './options';
import { getErc4626ContractViem, getSymbioticVaultContractViem, getSymbioticWithdrawalQueueContractViem } from '../../contracts';

export {
  symbioticVaultsOptions,
};

/**
 * ASSUMED endpoint (not live yet): curator backend list of DFS-integrated Symbiotic vaults.
 * Shape: [{ vault: EthAddress, apy: string, liquidity: string, poolSize: string }]
 * `apy` is a percent string. Only `apy` is consumed here — `liquidity`/`poolSize`
 * are recomputed on-chain because the instant-exit capacity must reflect the
 * current withdrawal-queue state.
 */
const SYMBIOTIC_CURATOR_API = 'https://curator-api.symbiotic.fi/api/v1/defisaver/vaults';

interface SymbioticApiVault {
  vault: EthAddress,
  apy: string,
  liquidity: string,
  poolSize: string,
}

export const getSymbioticVaultApy = async (vaultAddress: EthAddress): Promise<string | null> => {
  try {
    const res = await fetch(SYMBIOTIC_CURATOR_API, { signal: AbortSignal.timeout(5000) });
    if (!res.ok) throw new Error(`Symbiotic curator API returned ${res.status}`);
    const vaults = await res.json() as SymbioticApiVault[];
    const match = vaults.find((v) => v.vault.toLowerCase() === vaultAddress.toLowerCase());
    return match ? match.apy : null;
  } catch (err) {
    console.error('[getSymbioticVaultApy] Error fetching APY from curator API:', err);
    return null;
  }
};

/**
 * Instant-exit capacity of the vault, in asset units (raw).
 *
 * Honest semantics (VaultV2 + WithdrawalQueue):
 * - While the withdrawal queue holds pending shares, vault.redeem/withdraw revert
 *   with PendingWithdrawalQueue() for everyone except the queue -> capacity is 0.
 * - Otherwise capacity is withdrawable() = freeAssets() + delegator.deallocatable().
 *   withdrawable() is NONPAYABLE (not a view), so it must be simulated via eth_call.
 * - maxWithdraw/maxRedeem are NOT overridden by the vault (OZ default = full
 *   balance) and must never be trusted for liquidity.
 */
const _getInstantExitCapacity = async (provider: Client, vaultAddress: EthAddress, queueAddress: EthAddress): Promise<bigint> => {
  const symbioticVaultContract = getSymbioticVaultContractViem(provider, vaultAddress);
  const queueContract = getSymbioticWithdrawalQueueContractViem(provider, queueAddress);

  const pendingShares = await queueContract.read.pendingShares();
  if (pendingShares > BigInt(0)) return BigInt(0);

  const { result: withdrawable } = await symbioticVaultContract.simulate.withdrawable();
  return withdrawable;
};

export const _getSymbioticVaultData = async (provider: Client, network: NetworkNumber, symbioticVault: SymbioticVault, accounts: EthAddress[]): Promise<SavingsVaultData> => {
  const vaultContract = getErc4626ContractViem(provider, symbioticVault.address);
  const symbioticVaultContract = getSymbioticVaultContractViem(provider, symbioticVault.address);

  const shares: Record<EthAddress, bigint> = {};

  const [totalAssets, queueAddress] = await Promise.all([
    vaultContract.read.totalAssets(),
    symbioticVaultContract.read.withdrawalQueue(),
    ...accounts.map(async (account) => {
      const share = await vaultContract.read.balanceOf([account]);
      shares[account.toLowerCase() as EthAddress] = share;
    }),
  ]);

  const instantExitCapacity = await _getInstantExitCapacity(provider, symbioticVault.address, queueAddress);

  const poolSize = assetAmountInEth(totalAssets.toString(), symbioticVault.asset);
  const liquidity = assetAmountInEth(instantExitCapacity.toString(), symbioticVault.asset);

  const supplied: Record<EthAddress, string> = {};
  await Promise.all(accounts.map(async (account) => {
    const normalizedAccount = account.toLowerCase() as EthAddress;
    const share = shares[normalizedAccount] || BigInt(0);
    const assets = share === BigInt(0)
      ? BigInt(0)
      : await vaultContract.read.convertToAssets([share]);
    supplied[normalizedAccount] = assetAmountInEth(assets.toString(), symbioticVault.asset);
  }));

  return {
    poolSize,
    liquidity,
    supplied,
    asset: symbioticVault.asset,
    optionType: symbioticVault.type,
  };
};

export async function getSymbioticVaultData(provider: EthereumProvider, network: NetworkNumber, symbioticVault: SymbioticVault, accounts: EthAddress[]): Promise<SavingsVaultData> {
  return _getSymbioticVaultData(getViemProvider(provider, network, {
    batch: {
      multicall: {
        batchSize: 2500000,
      },
    },
  }), network, symbioticVault, accounts);
}

export const _getSymbioticQueueState = async (provider: Client, network: NetworkNumber, symbioticVault: SymbioticVault): Promise<SymbioticQueueState> => {
  const symbioticVaultContract = getSymbioticVaultContractViem(provider, symbioticVault.address);

  const queueAddress = await symbioticVaultContract.read.withdrawalQueue();
  const queueContract = getSymbioticWithdrawalQueueContractViem(provider, queueAddress);

  const [pendingShares, pendingAssets, totalRequested, totalRequests, apy] = await Promise.all([
    queueContract.read.pendingShares(),
    queueContract.read.pendingAssets(),
    queueContract.read.totalRequested(),
    queueContract.read.totalRequests(),
    getSymbioticVaultApy(symbioticVault.address),
  ]);

  const instantExitBlocked = pendingShares > BigInt(0);
  const withdrawable = instantExitBlocked
    ? BigInt(0)
    : (await symbioticVaultContract.simulate.withdrawable()).result;

  return {
    queueAddress,
    pendingShares: pendingShares.toString(),
    pendingAssets: assetAmountInEth(pendingAssets.toString(), symbioticVault.asset),
    totalRequested: totalRequested.toString(),
    totalRequests: totalRequests.toString(),
    instantExitBlocked,
    withdrawable: assetAmountInEth(withdrawable.toString(), symbioticVault.asset),
    apy,
  };
};

export async function getSymbioticQueueState(provider: EthereumProvider, network: NetworkNumber, symbioticVault: SymbioticVault): Promise<SymbioticQueueState> {
  return _getSymbioticQueueState(getViemProvider(provider, network, {
    batch: {
      multicall: {
        batchSize: 2500000,
      },
    },
  }), network, symbioticVault);
}
