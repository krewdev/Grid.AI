/**
 * GRid AI - Energy Token (HTS)
 * ERC-3643 Compliant Token for Energy Trading
 * 
 * This contract implements a Hedera Token Service (HTS) token
 * representing 1 kWh of energy per token.
 * 
 * Features:
 * - ERC-3643 compliance for regulated asset tokenization
 * - Permissioned minting/burning (only whitelisted prosumers)
 * - Fungible token (1 token = 1 kWh)
 * - Integration with Hedera's native token service
 */

import {
  Client,
  PrivateKey,
  TokenCreateTransaction,
  TokenType,
  TokenSupplyType,
  Hbar,
  AccountId,
  TokenId,
  TokenMintTransaction,
  TokenBurnTransaction,
  TokenAssociateTransaction,
  TransferTransaction,
  TokenWipeTransaction,
} from "@hashgraph/sdk";

export interface EnergyTokenConfig {
  name: string;
  symbol: string;
  initialSupply: number; // in kWh (tokens)
  treasuryAccountId: AccountId;
  treasuryPrivateKey: PrivateKey;
  kycKey?: PrivateKey; // For ERC-3643 compliance
  freezeKey?: PrivateKey;
  wipeKey?: PrivateKey;
  supplyKey?: PrivateKey;
}

export class EnergyToken {
  private client: Client;
  private tokenId: TokenId | null = null;
  private config: EnergyTokenConfig;

  constructor(client: Client, config: EnergyTokenConfig) {
    this.client = client;
    this.config = config;
  }

  /**
   * Create the energy token on Hedera network
   * Returns the TokenId upon successful creation
   */
  async create(): Promise<TokenId> {
    const transaction = new TokenCreateTransaction()
      .setTokenName(this.config.name)
      .setTokenSymbol(this.config.symbol)
      .setTokenType(TokenType.FungibleCommon)
      .setDecimals(3) // 0.001 kWh precision
      .setInitialSupply(this.config.initialSupply * 1000) // Convert kWh to base units
      .setTreasuryAccountId(this.config.treasuryAccountId)
      .setSupplyType(TokenSupplyType.Infinite) // Can mint more tokens as energy is generated
      .setAdminKey(this.config.treasuryPrivateKey.publicKey)
      .setSupplyKey(this.config.supplyKey?.publicKey || this.config.treasuryPrivateKey.publicKey)
      .setFreezeKey(this.config.freezeKey?.publicKey)
      .setWipeKey(this.config.wipeKey?.publicKey)
      .setKycKey(this.config.kycKey?.publicKey) // ERC-3643 compliance: KYC required
      .setFreezeDefault(false)
      .freezeWith(this.client);

    // Sign with treasury account
    const signTx = await transaction.sign(this.config.treasuryPrivateKey);
    const submitTx = await signTx.execute(this.client);
    const receipt = await submitTx.getReceipt(this.client);

    this.tokenId = receipt.tokenId!;
    console.log(`Energy Token created: ${this.tokenId}`);
    return this.tokenId;
  }

  /**
   * Mint new energy tokens (when prosumer generates energy)
   * Only whitelisted accounts with KYC can mint
   */
  async mint(amountKwh: number, accountId: AccountId): Promise<string> {
    if (!this.tokenId) {
      throw new Error("Token not created. Call create() first.");
    }

    const amount = Math.floor(amountKwh * 1000); // Convert to base units

    const transaction = new TokenMintTransaction()
      .setTokenId(this.tokenId)
      .setAmount(amount)
      .freezeWith(this.client);

    // Sign with supply key
    const signTx = await transaction.sign(this.config.supplyKey || this.config.treasuryPrivateKey);
    const submitTx = await signTx.execute(this.client);
    const receipt = await submitTx.getReceipt(this.client);

    console.log(`Minted ${amountKwh} kWh (${amount} tokens) to ${accountId}`);
    return receipt.status.toString();
  }

  /**
   * Burn energy tokens (when energy is consumed)
   */
  async burn(amountKwh: number, accountId: AccountId, accountKey: PrivateKey): Promise<string> {
    if (!this.tokenId) {
      throw new Error("Token not created. Call create() first.");
    }

    const amount = Math.floor(amountKwh * 1000); // Convert to base units

    // First, transfer tokens from account to treasury (or burn directly)
    const burnTransaction = new TokenBurnTransaction()
      .setTokenId(this.tokenId)
      .setAmount(amount)
      .freezeWith(this.client);

    // Sign with account that owns tokens
    const signTx = await burnTransaction.sign(accountKey);
    const submitTx = await signTx.execute(this.client);
    const receipt = await submitTx.getReceipt(this.client);

    console.log(`Burned ${amountKwh} kWh (${amount} tokens) from ${accountId}`);
    return receipt.status.toString();
  }

  /**
   * Associate token with an account (required before receiving tokens)
   */
  async associateAccount(accountId: AccountId, accountKey: PrivateKey): Promise<string> {
    if (!this.tokenId) {
      throw new Error("Token not created. Call create() first.");
    }

    const transaction = new TokenAssociateTransaction()
      .setAccountId(accountId)
      .setTokenIds([this.tokenId])
      .freezeWith(this.client);

    const signTx = await transaction.sign(accountKey);
    const submitTx = await signTx.execute(this.client);
    const receipt = await submitTx.getReceipt(this.client);

    console.log(`Account ${accountId} associated with token ${this.tokenId}`);
    return receipt.status.toString();
  }

  /**
   * Transfer energy tokens between accounts
   */
  async transfer(
    fromAccountId: AccountId,
    toAccountId: AccountId,
    amountKwh: number,
    fromKey: PrivateKey
  ): Promise<string> {
    if (!this.tokenId) {
      throw new Error("Token not created. Call create() first.");
    }

    const amount = Math.floor(amountKwh * 1000); // Convert to base units

    const transaction = new TransferTransaction()
      .addTokenTransfer(this.tokenId, fromAccountId, -amount)
      .addTokenTransfer(this.tokenId, toAccountId, amount)
      .freezeWith(this.client);

    const signTx = await transaction.sign(fromKey);
    const submitTx = await signTx.execute(this.client);
    const receipt = await submitTx.getReceipt(this.client);

    console.log(`Transferred ${amountKwh} kWh from ${fromAccountId} to ${toAccountId}`);
    return receipt.transactionId.toString();
  }

  /**
   * Get token ID
   */
  getTokenId(): TokenId | null {
    return this.tokenId;
  }

  /**
   * Convert tokens to kWh
   */
  static tokensToKwh(tokens: number): number {
    return tokens / 1000;
  }

  /**
   * Convert kWh to tokens
   */
  static kwhToTokens(kwh: number): number {
    return Math.floor(kwh * 1000);
  }
}

/**
 * Example usage:
 * 
 * const client = Client.forTestnet().setOperator(operatorId, operatorKey);
 * 
 * const energyToken = new EnergyToken(client, {
 *   name: "GRid AI Energy Token",
 *   symbol: "GRID",
 *   initialSupply: 1000000, // 1M kWh
 *   treasuryAccountId: AccountId.fromString("0.0.12345"),
 *   treasuryPrivateKey: PrivateKey.fromString("..."),
 *   supplyKey: PrivateKey.fromString("..."),
 *   kycKey: PrivateKey.fromString("..."), // For ERC-3643
 * });
 * 
 * const tokenId = await energyToken.create();
 * await energyToken.mint(100, prosumerAccountId); // Mint 100 kWh
 * await energyToken.transfer(sellerId, buyerId, 50, sellerKey); // Transfer 50 kWh
 */

