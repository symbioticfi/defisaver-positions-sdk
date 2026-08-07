import 'dotenv/config';
import Dec from 'decimal.js';
import * as sdk from '../src';
import { EthAddress, EthereumProvider, NetworkNumber } from '../src/types/common';
import { getProvider } from './utils/getProvider';

const { assert } = require('chai');

describe('Symbiotic Vaults', () => {
  let provider: EthereumProvider;

  before(async () => {
    provider = getProvider('RPC');
  });

  const fetchVaultData = async (
    vaultType: sdk.SymbioticVaultType,
    accounts: EthAddress[] = [],
  ) => {
    const vault = sdk.savings.symbioticVaults.symbioticVaultsOptions.getSymbioticVault(vaultType);
    const data = await sdk.savings.symbioticVaults.getSymbioticVaultData(provider, NetworkNumber.Eth, vault, accounts);
    console.log(`[${vaultType}]`, data);
    return data;
  };

  it('can fetch Keyrock Flagship USDC vault data', async function () {
    this.timeout(20000);
    const data = await fetchVaultData(sdk.SymbioticVaultType.SymbioticVaultKeyrockFlagshipUSDC);
    assert.isString(data.poolSize);
    assert.isString(data.liquidity);
    assert.equal(data.asset, 'USDC');
    assert.equal(data.optionType, sdk.SymbioticVaultType.SymbioticVaultKeyrockFlagshipUSDC);
  });

  it('can fetch KPK USDC vault data', async function () {
    this.timeout(20000);
    const data = await fetchVaultData(sdk.SymbioticVaultType.SymbioticVaultKpkUSDC);
    assert.isString(data.poolSize);
    assert.isString(data.liquidity);
    assert.equal(data.asset, 'USDC');
    assert.equal(data.optionType, sdk.SymbioticVaultType.SymbioticVaultKpkUSDC);
  });

  it('liquidity honestly reflects the withdrawal queue state', async function () {
    this.timeout(20000);
    const vault = sdk.savings.symbioticVaults.symbioticVaultsOptions.getSymbioticVault(sdk.SymbioticVaultType.SymbioticVaultKeyrockFlagshipUSDC);
    const [data, queueState] = await Promise.all([
      sdk.savings.symbioticVaults.getSymbioticVaultData(provider, NetworkNumber.Eth, vault, []),
      sdk.savings.symbioticVaults.getSymbioticQueueState(provider, NetworkNumber.Eth, vault),
    ]);
    console.log('[queueState]', queueState);
    if (queueState.instantExitBlocked) {
      assert.equal(data.liquidity, '0', 'liquidity must be 0 while the withdrawal queue is non-empty');
    } else {
      assert.isTrue(new Dec(data.liquidity).gte(0));
      assert.equal(queueState.pendingShares, '0');
    }
  });

  it('can fetch queue state for both vaults', async function () {
    this.timeout(20000);
    const vaultTypes = [
      sdk.SymbioticVaultType.SymbioticVaultKeyrockFlagshipUSDC,
      sdk.SymbioticVaultType.SymbioticVaultKpkUSDC,
    ];
    await Promise.all(vaultTypes.map(async (vaultType) => {
      const vault = sdk.savings.symbioticVaults.symbioticVaultsOptions.getSymbioticVault(vaultType);
      const queueState = await sdk.savings.symbioticVaults.getSymbioticQueueState(provider, NetworkNumber.Eth, vault);
      console.log(`[${vaultType}] queueState`, queueState);
      assert.isString(queueState.queueAddress);
      assert.match(queueState.queueAddress, /^0x[0-9a-fA-F]{40}$/);
      assert.isString(queueState.pendingShares);
      assert.isString(queueState.pendingAssets);
      assert.isString(queueState.totalRequested);
      assert.isString(queueState.totalRequests);
      assert.isBoolean(queueState.instantExitBlocked);
      assert.isString(queueState.withdrawable);
      // apy comes from an ASSUMED (not yet live) curator API -> null is a valid value
      assert.isTrue(queueState.apy === null || typeof queueState.apy === 'string');
    }));
  });

  it('can fetch supplied balance for an account', async function () {
    this.timeout(20000);
    // arbitrary holder check: zero address holds no shares
    const account = '0x0000000000000000000000000000000000000001' as EthAddress;
    const data = await fetchVaultData(sdk.SymbioticVaultType.SymbioticVaultKeyrockFlagshipUSDC, [account]);
    assert.isString(data.supplied[account]);
    assert.equal(data.supplied[account], '0');
  });
});
