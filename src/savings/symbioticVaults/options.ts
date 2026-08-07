import { SymbioticVault, SymbioticVaultType } from '../../types';

export const SYMBIOTIC_VAULT_KEYROCK_FLAGSHIP_USDC: SymbioticVault = {
  type: SymbioticVaultType.SymbioticVaultKeyrockFlagshipUSDC,
  name: 'Keyrock Flagship USDC',
  address: '0x007e0B8E99c6134E81A1eAAE754460E3202cB671',
  asset: 'USDC',
  deploymentBlock: 25581451,
  isLegacy: false,
};

export const SYMBIOTIC_VAULT_KPK_USDC: SymbioticVault = {
  type: SymbioticVaultType.SymbioticVaultKpkUSDC,
  name: 'KPK USDC LiquidLane',
  address: '0x8BcD746976885b5832bAD07B4921E3f2dD1D3703',
  asset: 'USDC',
  deploymentBlock: 25625486,
  isLegacy: false,
};

export const SYMBIOTIC_VAULTS: Record<SymbioticVaultType, SymbioticVault> = {
  [SymbioticVaultType.SymbioticVaultKeyrockFlagshipUSDC]: SYMBIOTIC_VAULT_KEYROCK_FLAGSHIP_USDC,
  [SymbioticVaultType.SymbioticVaultKpkUSDC]: SYMBIOTIC_VAULT_KPK_USDC,
};

export const getSymbioticVault = (type: SymbioticVaultType): SymbioticVault => SYMBIOTIC_VAULTS[type];
