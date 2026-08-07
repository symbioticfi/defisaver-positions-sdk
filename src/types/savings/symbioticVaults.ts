import { EthAddress } from '../common';

export enum SymbioticVaultType {
  SymbioticVaultKeyrockFlagshipUSDC = 'symbiotic_vault_keyrock_flagship_usdc',
  SymbioticVaultKpkUSDC = 'symbiotic_vault_kpk_usdc',
}

export interface SymbioticVault {
  type: SymbioticVaultType;
  name: string;
  address: EthAddress;
  asset: string;
  deploymentBlock: number;
  isLegacy: boolean;
}

export interface SymbioticQueueState {
  /** WithdrawalQueue (ERC-721) contract resolved via vault.withdrawalQueue() */
  queueAddress: EthAddress,
  /** Shares requested but not yet filled (raw share units) */
  pendingShares: string,
  /** Asset value of pending shares (in eth units of the underlying asset) */
  pendingAssets: string,
  /** Cumulative shares ever requested (raw share units) */
  totalRequested: string,
  /** Number of withdrawal requests ever created (tokenIds are 0-based, so the last minted tokenId is totalRequests - 1) */
  totalRequests: string,
  /**
   * True while the static pendingShares() view is > 0. Conservative: the vault's
   * actual gate runs sweepPending() inside redeem/withdraw (which can fill and
   * clear the queue in the same call) and reverts with PendingWithdrawalQueue()
   * only if pending shares remain AFTER that sweep — so a blocked=true report
   * may still allow a real redeem to succeed, never the other way around.
   */
  instantExitBlocked: boolean,
  /**
   * Instant-exit capacity (freeAssets + deallocatable) in eth units of the
   * underlying asset, simulated via the nonpayable withdrawable() function.
   * Hard-zeroed while instantExitBlocked is true (the capacity would not be
   * reachable through redeem/withdraw, so it is never reported). Also a
   * conservative lower bound: deallocatable() collapses all-or-nothing adapter
   * legs to zero, so a real redeem can succeed even when this reads 0.
   */
  withdrawable: string,
  /** APY (as percent string) from the curator backend API, null if the API is unavailable */
  apy: string | null,
}
