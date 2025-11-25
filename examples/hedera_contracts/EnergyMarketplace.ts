/**
 * GRid AI - P2P Energy Trading Platform
 * 
 * Smart contract for peer-to-peer energy trading on Hedera
 * 
 * Features:
 * - Create energy listings (sell orders)
 * - Accept listings (buy orders)
 * - Automated settlement with HBAR payment
 * - Order matching and escrow
 * - Commission tracking (0.5% to GRid AI)
 */

import {
  Client,
  PrivateKey,
  AccountId,
  TokenId,
  Hbar,
  TransferTransaction,
  TokenTransfer,
  ContractCreateTransaction,
  ContractFunctionParameters,
  ContractExecuteTransaction,
  ContractCallQuery,
  HbarUnit,
} from "@hashgraph/sdk";
import { EnergyToken } from "./EnergyToken";

export interface EnergyListing {
  listingId: string;
  sellerId: AccountId;
  amountKwh: number;
  pricePerKwh: number; // in tinybar (1 HBAR = 100,000,000 tinybar)
  expiryTime: number; // Unix timestamp
  status: "active" | "filled" | "cancelled" | "expired";
  createdAt: number;
}

export interface TradeResult {
  transactionId: string;
  listingId: string;
  buyerId: AccountId;
  sellerId: AccountId;
  amountKwh: number;
  totalPrice: Hbar;
  commission: Hbar;
  timestamp: number;
}

export class EnergyMarketplace {
  private client: Client;
  private energyToken: EnergyToken;
  private contractId: string | null = null;
  private gridAiAccountId: AccountId;
  private gridAiPrivateKey: PrivateKey;
  private commissionRate: number = 0.005; // 0.5%

  constructor(
    client: Client,
    energyToken: EnergyToken,
    gridAiAccountId: AccountId,
    gridAiPrivateKey: PrivateKey
  ) {
    this.client = client;
    this.energyToken = energyToken;
    this.gridAiAccountId = gridAiAccountId;
    this.gridAiPrivateKey = gridAiPrivateKey;
  }

  /**
   * Create a new energy listing (sell order)
   * Seller locks tokens in escrow until order is filled or cancelled
   */
  async createListing(
    sellerId: AccountId,
    sellerKey: PrivateKey,
    amountKwh: number,
    pricePerKwh: number, // in HBAR
    expiryHours: number = 24
  ): Promise<string> {
    const tokenId = this.energyToken.getTokenId();
    if (!tokenId) {
      throw new Error("Energy token not initialized");
    }

    // Calculate expiry timestamp
    const expiryTime = Math.floor(Date.now() / 1000) + expiryHours * 3600;

    // Transfer tokens from seller to escrow (this contract's account)
    // In a real implementation, this would be a smart contract account
    const escrowAccountId = this.gridAiAccountId; // Simplified: using GRid AI as escrow

    // Lock tokens in escrow
    await this.energyToken.transfer(
      sellerId,
      escrowAccountId,
      amountKwh,
      sellerKey
    );

    // Create listing record (in production, this would be stored on-chain via smart contract)
    const listingId = `listing_${Date.now()}_${sellerId.toString()}`;

    console.log(`Created listing ${listingId}: ${amountKwh} kWh at ${pricePerKwh} HBAR/kWh`);
    return listingId;
  }

  /**
   * Accept a listing (buy order)
   * Buyer sends HBAR, receives energy tokens, seller receives HBAR
   */
  async acceptListing(
    listingId: string,
    buyerId: AccountId,
    buyerKey: PrivateKey,
    listing: EnergyListing
  ): Promise<TradeResult> {
    if (listing.status !== "active") {
      throw new Error(`Listing ${listingId} is not active`);
    }

    if (Date.now() / 1000 > listing.expiryTime) {
      throw new Error(`Listing ${listingId} has expired`);
    }

    const tokenId = this.energyToken.getTokenId();
    if (!tokenId) {
      throw new Error("Energy token not initialized");
    }

    // Calculate total price and commission
    const totalPriceHbar = listing.amountKwh * listing.pricePerKwh;
    const commissionHbar = totalPriceHbar * this.commissionRate;
    const sellerReceivesHbar = totalPriceHbar - commissionHbar;

    // Convert to tinybar for Hedera transactions
    const totalPriceTinybar = Math.floor(totalPriceHbar * 100_000_000);
    const commissionTinybar = Math.floor(commissionHbar * 100_000_000);
    const sellerReceivesTinybar = totalPriceTinybar - commissionTinybar;

    // Step 1: Buyer pays HBAR (to escrow/contract)
    const paymentTransaction = new TransferTransaction()
      .addHbarTransfer(buyerId, new Hbar(-totalPriceHbar))
      .addHbarTransfer(this.gridAiAccountId, new Hbar(totalPriceHbar))
      .freezeWith(this.client);

    const signedPayment = await paymentTransaction.sign(buyerKey);
    const paymentResult = await signedPayment.execute(this.client);
    const paymentReceipt = await paymentResult.getReceipt(this.client);

    // Step 2: Transfer energy tokens from escrow to buyer
    await this.energyToken.transfer(
      this.gridAiAccountId,
      buyerId,
      listing.amountKwh,
      this.gridAiPrivateKey
    );

    // Step 3: Distribute HBAR: seller receives payment, GRid AI receives commission
    const distributionTransaction = new TransferTransaction()
      .addHbarTransfer(this.gridAiAccountId, new Hbar(-sellerReceivesHbar))
      .addHbarTransfer(listing.sellerId, new Hbar(sellerReceivesHbar))
      .freezeWith(this.client);

    // Commission stays with GRid AI account (already received in step 1)
    const signedDistribution = await distributionTransaction.sign(this.gridAiPrivateKey);
    await signedDistribution.execute(this.client);

    const tradeResult: TradeResult = {
      transactionId: paymentReceipt.transactionId.toString(),
      listingId,
      buyerId,
      sellerId: listing.sellerId,
      amountKwh: listing.amountKwh,
      totalPrice: new Hbar(totalPriceHbar),
      commission: new Hbar(commissionHbar),
      timestamp: Date.now(),
    };

    console.log(`Trade executed: ${listing.amountKwh} kWh for ${totalPriceHbar} HBAR`);
    console.log(`  Seller receives: ${sellerReceivesHbar} HBAR`);
    console.log(`  GRid AI commission: ${commissionHbar} HBAR`);

    return tradeResult;
  }

  /**
   * Cancel a listing and refund locked tokens
   */
  async cancelListing(
    listingId: string,
    sellerId: AccountId,
    sellerKey: PrivateKey,
    listing: EnergyListing
  ): Promise<string> {
    if (listing.status !== "active") {
      throw new Error(`Listing ${listingId} cannot be cancelled (status: ${listing.status})`);
    }

    if (listing.sellerId.toString() !== sellerId.toString()) {
      throw new Error("Only the seller can cancel their listing");
    }

    // Refund tokens from escrow back to seller
    await this.energyToken.transfer(
      this.gridAiAccountId,
      sellerId,
      listing.amountKwh,
      this.gridAiPrivateKey
    );

    console.log(`Cancelled listing ${listingId}, refunded ${listing.amountKwh} kWh to seller`);
    return `cancelled_${listingId}`;
  }

  /**
   * Get current market price (average of recent trades)
   * In production, this would query on-chain data
   */
  async getMarketPrice(): Promise<number> {
    // Simplified: return a fixed price or query from oracle
    // In production, this would aggregate recent trade prices
    return 0.05; // 0.05 HBAR per kWh (example)
  }

  /**
   * Calculate commission for a trade
   */
  calculateCommission(amountKwh: number, pricePerKwh: number): Hbar {
    const totalPrice = amountKwh * pricePerKwh;
    const commission = totalPrice * this.commissionRate;
    return new Hbar(commission);
  }
}

/**
 * Example usage:
 * 
 * const client = Client.forTestnet().setOperator(operatorId, operatorKey);
 * const energyToken = new EnergyToken(client, config);
 * await energyToken.create();
 * 
 * const marketplace = new EnergyMarketplace(
 *   client,
 *   energyToken,
 *   gridAiAccountId,
 *   gridAiPrivateKey
 * );
 * 
 * // Seller creates listing
 * const listingId = await marketplace.createListing(
 *   sellerId,
 *   sellerKey,
 *   100, // 100 kWh
 *   0.05 // 0.05 HBAR per kWh
 * );
 * 
 * // Buyer accepts listing
 * const trade = await marketplace.acceptListing(
 *   listingId,
 *   buyerId,
 *   buyerKey,
 *   listingData
 * );
 */

