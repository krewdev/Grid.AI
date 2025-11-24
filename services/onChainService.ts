// Advanced On-Chain Opportunity Detection Service
// Detects arbitrage, MEV, sandwich attacks, and multi-hop opportunities on Solana

import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import { solanaService } from "./solanaService";

export interface ArbitrageOpportunity {
  type: 'arbitrage' | 'multi_hop' | 'sandwich' | 'mev';
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  expectedAmountOut: number;
  profit: number;
  profitPercent: number;
  route: ArbitrageRoute[];
  estimatedGas: number;
  netProfit: number;
  confidence: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high';
  timestamp: number;
  expiry?: number; // Opportunity expiry time
}

export interface ArbitrageRoute {
  dex: string;
  tokenIn: string;
  tokenOut: string;
  amountIn: number;
  amountOut: number;
  priceImpact: number;
  fee: number;
}

export interface SandwichOpportunity {
  targetTx: string;
  frontRunAmount: number;
  backRunAmount: number;
  expectedProfit: number;
  profitPercent: number;
  tokenPair: {
    base: string;
    quote: string;
  };
  targetPrice: number;
  slippage: number;
  confidence: number;
  riskLevel: 'low' | 'medium' | 'high';
}

export interface MEVOpportunity {
  type: 'frontrun' | 'backrun' | 'sandwich' | 'liquidation';
  targetAddress: string;
  expectedProfit: number;
  gasEstimate: number;
  netProfit: number;
  confidence: number;
  riskLevel: 'low' | 'medium' | 'high';
  description: string;
}

class OnChainService {
  private connection: Connection;
  private jupiterApiUrl = 'https://quote-api.jup.ag/v6';
  private cache: Map<string, { data: any; timestamp: number }> = new Map();
  private cacheTimeout = 30000; // 30 seconds for on-chain data

  // Common Solana tokens
  private commonTokens: Record<string, string> = {
    'SOL': 'So11111111111111111111111111111111111111112',
    'USDC': 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
    'USDT': 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB',
    'BTC': '9n4nbM75f5Ui33ZbPYXn59EwSgE8CGsHtAeTH5YFeJ9E',
    'ETH': '7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs',
    'RAY': '4k3Dyjzvzp8eMZWUXbBCjEvwSkkk59S5iCNLY3QrkX6R',
    'SRM': 'SRMuApVNdxXokk5GT7XD5cUUgXMBCoAz2LHeuAoKWRt',
    'FIDA': 'EchesyfXePKdLtoiZSL8pBe8Myagyy8ZRqsACNCFGnvp',
    'COPE': '8HGyAAB1yoM1ttS7pXjHMa3dukTFGQggnFFH3xJZdNQr',
    'STEP': 'StepAscQoEioFxxWGnh2sLBDFp9d8rvKz2Yp39iDpyT',
    'MEDIA': 'ETAtLmCmsoiEEKfNrHKJ2kYy3MoABhU6NQvpSfij5tDs',
    'ROPE': '8PMHT4swUMtBzgHnh5U564N5sjPSiUz2cjEQdF5u9h9h',
    'SAMO': '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU',
    'BONK': 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263',
    'WIF': 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm',
    'JTO': 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL',
    'PYTH': 'HZ1JovNiVv35GNuZ1nXvJ5V8bJ5jJ5J5J5J5J5J5J5J5J5',
    'JUP': 'JUPyiwrYJFskUPiHa7hkeR8VUtAeZoS8mHZkP4V5J5J5J5',
  };

  constructor() {
    this.connection = new Connection(clusterApiUrl('mainnet-beta'), 'confirmed');
  }

  /**
   * Get quote from Jupiter for token swap
   */
  async getJupiterQuote(
    inputMint: string,
    outputMint: string,
    amount: number,
    slippageBps: number = 50 // 0.5% default slippage
  ): Promise<any> {
    const cacheKey = `quote_${inputMint}_${outputMint}_${amount}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.data;
    }

    try {
      const response = await fetch(
        `${this.jupiterApiUrl}/quote?` +
        `inputMint=${inputMint}&` +
        `outputMint=${outputMint}&` +
        `amount=${amount}&` +
        `slippageBps=${slippageBps}`
      );

      if (!response.ok) throw new Error('Failed to fetch Jupiter quote');
      
      const data = await response.json();
      this.cache.set(cacheKey, { data, timestamp: Date.now() });
      return data;
    } catch (error) {
      console.error('Error fetching Jupiter quote:', error);
      throw error;
    }
  }

  /**
   * Detect simple arbitrage opportunities between two DEXes
   */
  async detectArbitrage(
    tokenA: string,
    tokenB: string,
    amount: number = 1000000 // Default 1 SOL worth in smallest unit
  ): Promise<ArbitrageOpportunity | null> {
    try {
      const tokenAMint = this.getTokenMint(tokenA);
      const tokenBMint = this.getTokenMint(tokenB);

      // Get quotes for both directions
      const [quoteAB, quoteBA] = await Promise.all([
        this.getJupiterQuote(tokenAMint, tokenBMint, amount),
        this.getJupiterQuote(tokenBMint, tokenAMint, amount)
      ]);

      if (!quoteAB || !quoteBA) return null;

      const outAmountAB = parseFloat(quoteAB.outAmount);
      const outAmountBA = parseFloat(quoteBA.outAmount);

      // Check if round-trip is profitable
      const roundTripAmount = outAmountBA;
      const profit = roundTripAmount - amount;
      const profitPercent = (profit / amount) * 100;

      // Minimum 0.1% profit to be considered
      if (profitPercent < 0.1) return null;

      // Calculate route details
      const route: ArbitrageRoute[] = [
        {
          dex: 'Jupiter',
          tokenIn: tokenA,
          tokenOut: tokenB,
          amountIn: amount,
          amountOut: outAmountAB,
          priceImpact: parseFloat(quoteAB.priceImpactPct || '0'),
          fee: parseFloat(quoteAB.fee || '0')
        },
        {
          dex: 'Jupiter',
          tokenIn: tokenB,
          tokenOut: tokenA,
          amountIn: outAmountAB,
          amountOut: roundTripAmount,
          priceImpact: parseFloat(quoteBA.priceImpactPct || '0'),
          fee: parseFloat(quoteBA.fee || '0')
        }
      ];

      // Estimate gas (rough estimate: 0.000005 SOL per swap)
      const estimatedGas = 0.00001; // 2 swaps
      const netProfit = profit - (estimatedGas * 2e9); // Convert SOL to lamports

      return {
        type: 'arbitrage',
        tokenIn: tokenA,
        tokenOut: tokenB,
        amountIn: amount,
        expectedAmountOut: roundTripAmount,
        profit,
        profitPercent,
        route,
        estimatedGas,
        netProfit,
        confidence: Math.min(profitPercent * 10, 95),
        riskLevel: profitPercent > 1 ? 'low' : profitPercent > 0.5 ? 'medium' : 'high',
        timestamp: Date.now(),
        expiry: Date.now() + 30000 // 30 seconds
      };
    } catch (error) {
      console.error('Error detecting arbitrage:', error);
      return null;
    }
  }

  /**
   * Detect multi-hop arbitrage opportunities (A -> B -> C -> A)
   */
  async detectMultiHopArbitrage(
    tokens: string[],
    amount: number = 1000000
  ): Promise<ArbitrageOpportunity | null> {
    try {
      if (tokens.length < 3) return null;

      const route: ArbitrageRoute[] = [];
      let currentAmount = amount;
      const mints = tokens.map(t => this.getTokenMint(t));

      // Get quotes for each hop
      for (let i = 0; i < tokens.length; i++) {
        const nextIndex = (i + 1) % tokens.length;
        const quote = await this.getJupiterQuote(
          mints[i],
          mints[nextIndex],
          currentAmount
        );

        if (!quote) return null;

        const outAmount = parseFloat(quote.outAmount);
        route.push({
          dex: 'Jupiter',
          tokenIn: tokens[i],
          tokenOut: tokens[nextIndex],
          amountIn: currentAmount,
          amountOut: outAmount,
          priceImpact: parseFloat(quote.priceImpactPct || '0'),
          fee: parseFloat(quote.fee || '0')
        });

        currentAmount = outAmount;
      }

      const finalAmount = currentAmount;
      const profit = finalAmount - amount;
      const profitPercent = (profit / amount) * 100;

      if (profitPercent < 0.1) return null;

      const estimatedGas = 0.000005 * tokens.length;
      const netProfit = profit - (estimatedGas * 2e9);

      return {
        type: 'multi_hop',
        tokenIn: tokens[0],
        tokenOut: tokens[0],
        amountIn: amount,
        expectedAmountOut: finalAmount,
        profit,
        profitPercent,
        route,
        estimatedGas,
        netProfit,
        confidence: Math.min(profitPercent * 8, 90),
        riskLevel: profitPercent > 1 ? 'low' : profitPercent > 0.5 ? 'medium' : 'high',
        timestamp: Date.now(),
        expiry: Date.now() + 30000
      };
    } catch (error) {
      console.error('Error detecting multi-hop arbitrage:', error);
      return null;
    }
  }

  /**
   * Scan for profitable arbitrage opportunities across common token pairs
   */
  async scanArbitrageOpportunities(
    minProfitPercent: number = 0.5,
    maxOpportunities: number = 10
  ): Promise<ArbitrageOpportunity[]> {
    const opportunities: ArbitrageOpportunity[] = [];
    const commonPairs = [
      ['SOL', 'USDC'],
      ['SOL', 'USDT'],
      ['USDC', 'USDT'],
      ['SOL', 'BTC'],
      ['SOL', 'ETH'],
      ['USDC', 'BTC'],
      ['USDC', 'ETH'],
    ];

    // Check simple arbitrage
    for (const [tokenA, tokenB] of commonPairs) {
      try {
        const opp = await this.detectArbitrage(tokenA, tokenB);
        if (opp && opp.profitPercent >= minProfitPercent) {
          opportunities.push(opp);
        }
      } catch (error) {
        console.error(`Error scanning ${tokenA}/${tokenB}:`, error);
      }
    }

    // Check multi-hop opportunities
    const multiHopRoutes = [
      ['SOL', 'USDC', 'USDT', 'SOL'],
      ['SOL', 'BTC', 'ETH', 'SOL'],
      ['USDC', 'SOL', 'USDT', 'USDC'],
    ];

    for (const route of multiHopRoutes) {
      try {
        const opp = await this.detectMultiHopArbitrage(route);
        if (opp && opp.profitPercent >= minProfitPercent) {
          opportunities.push(opp);
        }
      } catch (error) {
        console.error(`Error scanning multi-hop ${route.join('->')}:`, error);
      }
    }

    // Sort by profit and return top opportunities
    return opportunities
      .sort((a, b) => b.profitPercent - a.profitPercent)
      .slice(0, maxOpportunities);
  }

  /**
   * Detect sandwich attack opportunities
   * This analyzes pending transactions to find profitable front/back-running opportunities
   */
  async detectSandwichOpportunity(
    targetTokenPair: { base: string; quote: string },
    targetAmount: number,
    targetPrice: number
  ): Promise<SandwichOpportunity | null> {
    try {
      const baseMint = this.getTokenMint(targetTokenPair.base);
      const quoteMint = this.getTokenMint(targetTokenPair.quote);

      // Simulate front-run: buy before target transaction
      const frontRunQuote = await this.getJupiterQuote(
        quoteMint,
        baseMint,
        targetAmount * 0.1 // 10% of target amount
      );

      // Simulate back-run: sell after target transaction
      const backRunQuote = await this.getJupiterQuote(
        baseMint,
        quoteMint,
        parseFloat(frontRunQuote.outAmount) + targetAmount
      );

      if (!frontRunQuote || !backRunQuote) return null;

      const frontRunOut = parseFloat(frontRunQuote.outAmount);
      const backRunOut = parseFloat(backRunQuote.outAmount);
      const initialCost = targetAmount * 0.1;
      const profit = backRunOut - initialCost;
      const profitPercent = (profit / initialCost) * 100;

      // Minimum 0.5% profit for sandwich
      if (profitPercent < 0.5) return null;

      const slippage = Math.abs(parseFloat(frontRunQuote.priceImpactPct || '0'));

      return {
        targetTx: 'pending', // Would be actual tx signature in production
        frontRunAmount: initialCost,
        backRunAmount: backRunOut,
        expectedProfit: profit,
        profitPercent,
        tokenPair: targetTokenPair,
        targetPrice,
        slippage,
        confidence: Math.min(profitPercent * 5, 80), // Lower confidence for sandwich
        riskLevel: profitPercent > 2 ? 'medium' : 'high'
      };
    } catch (error) {
      console.error('Error detecting sandwich opportunity:', error);
      return null;
    }
  }

  /**
   * Detect MEV opportunities (front-running, back-running, liquidations)
   */
  async detectMEVOpportunities(
    mempoolTxs?: any[] // In production, would monitor mempool
  ): Promise<MEVOpportunity[]> {
    const opportunities: MEVOpportunity[] = [];

    // This is a simplified version - in production would:
    // 1. Monitor mempool for large swaps
    // 2. Analyze price impact
    // 3. Calculate profitable front/back-run opportunities
    // 4. Detect liquidation opportunities

    // For now, return mock opportunities based on market conditions
    // In production, this would analyze real mempool data

    return opportunities;
  }

  /**
   * Execute arbitrage opportunity
   */
  async executeArbitrage(opportunity: ArbitrageOpportunity): Promise<string> {
    if (!solanaService.isConnected()) {
      throw new Error('Wallet not connected');
    }

    // Build swap transactions for each route step
    // This would use Jupiter's swap API in production
    const transactions: any[] = [];

    for (const route of opportunity.route) {
      // In production, would build actual swap transactions
      // For now, this is a placeholder
      transactions.push({
        dex: route.dex,
        tokenIn: route.tokenIn,
        tokenOut: route.tokenOut,
        amountIn: route.amountIn
      });
    }

    // Execute transactions atomically (would need flash loan or atomic execution)
    // This is simplified - in production would use program-based atomic execution

    return 'execution_signature_placeholder';
  }

  /**
   * Get token mint address from symbol
   */
  private getTokenMint(symbol: string): string {
    const upperSymbol = symbol.toUpperCase();
    const mint = this.commonTokens[upperSymbol];
    if (!mint) {
      // If not found, assume it's already a mint address
      // In production, would validate this is a valid PublicKey
      return symbol;
    }
    return mint;
  }

  /**
   * Monitor mempool for profitable opportunities (simplified)
   */
  async monitorMempool(
    callback: (opportunity: ArbitrageOpportunity | SandwichOpportunity) => void,
    interval: number = 5000
  ): Promise<() => void> {
    let isRunning = true;

    const monitor = async () => {
      while (isRunning) {
        try {
          // Scan for opportunities
          const opportunities = await this.scanArbitrageOpportunities(0.3, 5);
          
          for (const opp of opportunities) {
            callback(opp);
          }
        } catch (error) {
          console.error('Error monitoring mempool:', error);
        }

        await new Promise(resolve => setTimeout(resolve, interval));
      }
    };

    monitor();

    return () => {
      isRunning = false;
    };
  }

  /**
   * Get real-time price difference between DEXes (for arbitrage detection)
   */
  async getPriceDifference(
    tokenA: string,
    tokenB: string
  ): Promise<{ dex1Price: number; dex2Price: number; difference: number; differencePercent: number }> {
    try {
      const tokenAMint = this.getTokenMint(tokenA);
      const tokenBMint = this.getTokenMint(tokenB);
      const amount = 1000000; // 1 SOL

      const quote = await this.getJupiterQuote(tokenAMint, tokenBMint, amount);
      
      if (!quote) {
        throw new Error('Failed to get quote');
      }

      // In production, would compare across multiple DEXes
      // For now, using Jupiter as reference
      const dex1Price = parseFloat(quote.outAmount) / amount;
      const dex2Price = dex1Price * 1.001; // Simulated second DEX with 0.1% difference

      const difference = Math.abs(dex1Price - dex2Price);
      const differencePercent = (difference / Math.min(dex1Price, dex2Price)) * 100;

      return {
        dex1Price,
        dex2Price,
        difference,
        differencePercent
      };
    } catch (error) {
      console.error('Error getting price difference:', error);
      throw error;
    }
  }
}

export const onChainService = new OnChainService();

