// Comprehensive Trading Service for World-Class Trading Agent

export interface PriceData {
  symbol: string;
  price: number;
  change24h: number;
  changePercent24h: number;
  volume24h: number;
  marketCap?: number;
  high24h?: number;
  low24h?: number;
  timestamp: number;
}

export interface TechnicalIndicator {
  name: string;
  value: number;
  signal: 'bullish' | 'bearish' | 'neutral';
  strength: number; // 0-100
}

export interface MarketAnalysis {
  symbol: string;
  currentPrice: number;
  trend: 'bullish' | 'bearish' | 'neutral';
  support: number;
  resistance: number;
  indicators: TechnicalIndicator[];
  recommendation: 'buy' | 'sell' | 'hold';
  confidence: number; // 0-100
  riskLevel: 'low' | 'medium' | 'high';
  reasoning: string;
}

export interface PortfolioPosition {
  symbol: string;
  amount: number;
  avgPrice: number;
  currentPrice: number;
  value: number;
  pnl: number;
  pnlPercent: number;
}

export interface Portfolio {
  totalValue: number;
  totalCost: number;
  totalPnl: number;
  totalPnlPercent: number;
  positions: PortfolioPosition[];
}

class TradingService {
  private baseUrl = 'https://api.coingecko.com/api/v3';
  private cache: Map<string, { data: any; timestamp: number }> = new Map();
  private cacheTimeout = 60000; // 1 minute cache

  // Get current price for a cryptocurrency
  async getPrice(symbol: string): Promise<PriceData> {
    const cacheKey = `price_${symbol.toLowerCase()}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.cacheTimeout) {
      return cached.data;
    }

    try {
      const coinId = this.getCoinGeckoId(symbol);
      const response = await fetch(
        `${this.baseUrl}/simple/price?ids=${coinId}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true&include_24hr_high=true&include_24hr_low=true`
      );
      
      if (!response.ok) throw new Error('Failed to fetch price');
      
      const data = await response.json();
      const coinData = data[coinId];
      
      const priceData: PriceData = {
        symbol: symbol.toUpperCase(),
        price: coinData.usd,
        change24h: coinData.usd_24h_change || 0,
        changePercent24h: coinData.usd_24h_change || 0,
        volume24h: coinData.usd_24h_vol || 0,
        marketCap: coinData.usd_market_cap || 0,
        high24h: coinData.usd_24h_high || 0,
        low24h: coinData.usd_24h_low || 0,
        timestamp: Date.now()
      };

      this.cache.set(cacheKey, { data: priceData, timestamp: Date.now() });
      return priceData;
    } catch (error) {
      console.error('Error fetching price:', error);
      throw new Error(`Failed to fetch price for ${symbol}`);
    }
  }

  // Get multiple prices at once
  async getPrices(symbols: string[]): Promise<PriceData[]> {
    const coinIds = symbols.map(s => this.getCoinGeckoId(s)).join(',');
    
    try {
      const response = await fetch(
        `${this.baseUrl}/simple/price?ids=${coinIds}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true`
      );
      
      if (!response.ok) throw new Error('Failed to fetch prices');
      
      const data = await response.json();
      return symbols.map(symbol => {
        const coinId = this.getCoinGeckoId(symbol);
        const coinData = data[coinId];
        return {
          symbol: symbol.toUpperCase(),
          price: coinData.usd,
          change24h: coinData.usd_24h_change || 0,
          changePercent24h: coinData.usd_24h_change || 0,
          volume24h: coinData.usd_24h_vol || 0,
          marketCap: coinData.usd_market_cap || 0,
          timestamp: Date.now()
        };
      });
    } catch (error) {
      console.error('Error fetching prices:', error);
      throw new Error('Failed to fetch prices');
    }
  }

  // Get historical price data for technical analysis
  async getHistoricalData(symbol: string, days: number = 30): Promise<number[]> {
    try {
      const coinId = this.getCoinGeckoId(symbol);
      const response = await fetch(
        `${this.baseUrl}/coins/${coinId}/market_chart?vs_currency=usd&days=${days}`
      );
      
      if (!response.ok) throw new Error('Failed to fetch historical data');
      
      const data = await response.json();
      return data.prices.map((p: [number, number]) => p[1]); // Extract prices
    } catch (error) {
      console.error('Error fetching historical data:', error);
      throw new Error(`Failed to fetch historical data for ${symbol}`);
    }
  }

  // Calculate technical indicators
  async calculateIndicators(symbol: string): Promise<TechnicalIndicator[]> {
    try {
      const prices = await this.getHistoricalData(symbol, 30);
      const currentPrice = prices[prices.length - 1];
      
      const indicators: TechnicalIndicator[] = [];

      // Simple Moving Average (SMA)
      const sma20 = this.calculateSMA(prices.slice(-20));
      const sma10 = this.calculateSMA(prices.slice(-10));
      indicators.push({
        name: 'SMA 20',
        value: sma20,
        signal: currentPrice > sma20 ? 'bullish' : 'bearish',
        strength: Math.abs((currentPrice - sma20) / sma20 * 100)
      });

      // RSI (Relative Strength Index)
      const rsi = this.calculateRSI(prices.slice(-14));
      indicators.push({
        name: 'RSI',
        value: rsi,
        signal: rsi > 70 ? 'bearish' : rsi < 30 ? 'bullish' : 'neutral',
        strength: Math.abs(rsi - 50) * 2
      });

      // MACD
      const macd = this.calculateMACD(prices);
      indicators.push({
        name: 'MACD',
        value: macd,
        signal: macd > 0 ? 'bullish' : 'bearish',
        strength: Math.abs(macd / currentPrice * 100)
      });

      // Volume Analysis
      const avgVolume = prices.slice(-20).reduce((a, b) => a + b, 0) / 20;
      const recentVolume = prices.slice(-5).reduce((a, b) => a + b, 0) / 5;
      indicators.push({
        name: 'Volume Trend',
        value: recentVolume / avgVolume,
        signal: recentVolume > avgVolume * 1.2 ? 'bullish' : 'bearish',
        strength: Math.min(Math.abs((recentVolume / avgVolume - 1) * 100), 100)
      });

      return indicators;
    } catch (error) {
      console.error('Error calculating indicators:', error);
      return [];
    }
  }

  // Comprehensive market analysis
  async analyzeMarket(symbol: string): Promise<MarketAnalysis> {
    try {
      const [priceData, indicators] = await Promise.all([
        this.getPrice(symbol),
        this.calculateIndicators(symbol)
      ]);

      const prices = await this.getHistoricalData(symbol, 30);
      const support = Math.min(...prices.slice(-20));
      const resistance = Math.max(...prices.slice(-20));

      // Determine trend
      const bullishSignals = indicators.filter(i => i.signal === 'bullish').length;
      const bearishSignals = indicators.filter(i => i.signal === 'bearish').length;
      const trend = bullishSignals > bearishSignals ? 'bullish' : 
                   bearishSignals > bullishSignals ? 'bearish' : 'neutral';

      // Calculate recommendation
      let recommendation: 'buy' | 'sell' | 'hold' = 'hold';
      let confidence = 50;
      let riskLevel: 'low' | 'medium' | 'high' = 'medium';

      if (trend === 'bullish' && bullishSignals >= 3) {
        recommendation = 'buy';
        confidence = Math.min(50 + bullishSignals * 10, 90);
        riskLevel = priceData.changePercent24h > 10 ? 'high' : 'medium';
      } else if (trend === 'bearish' && bearishSignals >= 3) {
        recommendation = 'sell';
        confidence = Math.min(50 + bearishSignals * 10, 90);
        riskLevel = Math.abs(priceData.changePercent24h) > 10 ? 'high' : 'medium';
      }

      // Generate reasoning
      const reasoning = this.generateReasoning(priceData, indicators, trend, support, resistance);

      return {
        symbol: priceData.symbol,
        currentPrice: priceData.price,
        trend,
        support,
        resistance,
        indicators,
        recommendation,
        confidence,
        riskLevel,
        reasoning
      };
    } catch (error) {
      console.error('Error analyzing market:', error);
      throw new Error(`Failed to analyze market for ${symbol}`);
    }
  }

  // Portfolio analysis
  async calculatePortfolio(positions: { symbol: string; amount: number; avgPrice: number }[]): Promise<Portfolio> {
    const portfolioPositions = await Promise.all(
      positions.map(async pos => {
        const priceData = await this.getPrice(pos.symbol);
        const currentValue = pos.amount * priceData.price;
        const cost = pos.amount * pos.avgPrice;
        const pnl = currentValue - cost;
        const pnlPercent = (pnl / cost) * 100;

        return {
          symbol: pos.symbol,
          amount: pos.amount,
          avgPrice: pos.avgPrice,
          currentPrice: priceData.price,
          value: currentValue,
          pnl,
          pnlPercent
        };
      })
    );

    const totalValue = portfolioPositions.reduce((sum, p) => sum + p.value, 0);
    const totalCost = portfolioPositions.reduce((sum, p) => sum + (p.amount * p.avgPrice), 0);
    const totalPnl = totalValue - totalCost;
    const totalPnlPercent = (totalPnl / totalCost) * 100;

    return {
      totalValue,
      totalCost,
      totalPnl,
      totalPnlPercent,
      positions: portfolioPositions
    };
  }

  // Risk management: Calculate position size
  calculatePositionSize(
    accountBalance: number,
    riskPercent: number,
    entryPrice: number,
    stopLossPrice: number
  ): { positionSize: number; riskAmount: number } {
    const riskAmount = accountBalance * (riskPercent / 100);
    const priceRisk = Math.abs(entryPrice - stopLossPrice);
    const positionSize = riskAmount / priceRisk;

    return { positionSize, riskAmount };
  }

  // Helper: Calculate SMA
  private calculateSMA(prices: number[]): number {
    return prices.reduce((a, b) => a + b, 0) / prices.length;
  }

  // Helper: Calculate RSI
  private calculateRSI(prices: number[], period: number = 14): number {
    if (prices.length < period + 1) return 50;

    let gains = 0;
    let losses = 0;

    for (let i = prices.length - period; i < prices.length; i++) {
      const change = prices[i] - prices[i - 1];
      if (change > 0) gains += change;
      else losses += Math.abs(change);
    }

    const avgGain = gains / period;
    const avgLoss = losses / period;

    if (avgLoss === 0) return 100;
    const rs = avgGain / avgLoss;
    return 100 - (100 / (1 + rs));
  }

  // Helper: Calculate MACD
  private calculateMACD(prices: number[]): number {
    if (prices.length < 26) return 0;
    const ema12 = this.calculateEMA(prices.slice(-12), 12);
    const ema26 = this.calculateEMA(prices.slice(-26), 26);
    return ema12 - ema26;
  }

  // Helper: Calculate EMA
  private calculateEMA(prices: number[], period: number): number {
    const multiplier = 2 / (period + 1);
    let ema = prices[0];
    for (let i = 1; i < prices.length; i++) {
      ema = (prices[i] * multiplier) + (ema * (1 - multiplier));
    }
    return ema;
  }

  // Generate reasoning for analysis
  private generateReasoning(
    priceData: PriceData,
    indicators: TechnicalIndicator[],
    trend: string,
    support: number,
    resistance: number
  ): string {
    const parts: string[] = [];

    parts.push(`Current price: $${priceData.price.toFixed(2)} (${priceData.changePercent24h > 0 ? '+' : ''}${priceData.changePercent24h.toFixed(2)}% 24h)`);
    
    const bullishIndicators = indicators.filter(i => i.signal === 'bullish');
    const bearishIndicators = indicators.filter(i => i.signal === 'bearish');
    
    if (bullishIndicators.length > 0) {
      parts.push(`Bullish signals: ${bullishIndicators.map(i => i.name).join(', ')}`);
    }
    if (bearishIndicators.length > 0) {
      parts.push(`Bearish signals: ${bearishIndicators.map(i => i.name).join(', ')}`);
    }

    parts.push(`Support: $${support.toFixed(2)}, Resistance: $${resistance.toFixed(2)}`);
    parts.push(`Trend: ${trend.toUpperCase()}`);

    return parts.join('. ');
  }

  // Map common symbols to CoinGecko IDs
  private getCoinGeckoId(symbol: string): string {
    const mapping: Record<string, string> = {
      'BTC': 'bitcoin',
      'ETH': 'ethereum',
      'SOL': 'solana',
      'BNB': 'binancecoin',
      'XRP': 'ripple',
      'ADA': 'cardano',
      'DOGE': 'dogecoin',
      'MATIC': 'matic-network',
      'DOT': 'polkadot',
      'AVAX': 'avalanche-2',
      'LINK': 'chainlink',
      'UNI': 'uniswap',
      'ATOM': 'cosmos',
      'LTC': 'litecoin',
      'ALGO': 'algorand',
      'NEAR': 'near',
      'FTM': 'fantom',
      'SAND': 'the-sandbox',
      'MANA': 'decentraland',
      'AAVE': 'aave',
      'MKR': 'maker',
      'COMP': 'compound-governance-token',
      'CRV': 'curve-dao-token',
      'YFI': 'yearn-finance',
      'SNX': 'havven',
      'SUSHI': 'sushi',
      '1INCH': '1inch',
      'BAL': 'balancer',
      'ZRX': '0x',
      'ENJ': 'enjincoin',
      'BAT': 'basic-attention-token',
      'ZEC': 'zcash',
      'DASH': 'dash',
      'XMR': 'monero',
      'ETC': 'ethereum-classic',
      'BCH': 'bitcoin-cash',
      'EOS': 'eos',
      'TRX': 'tron',
      'XLM': 'stellar',
      'VET': 'vechain',
      'FIL': 'filecoin',
      'THETA': 'theta-token',
      'ICP': 'internet-computer',
      'APT': 'aptos',
      'ARB': 'arbitrum',
      'OP': 'optimism',
      'SUI': 'sui',
      'SEI': 'sei-network',
      'TIA': 'celestia',
      'INJ': 'injective-protocol',
      'PEPE': 'pepe',
      'SHIB': 'shiba-inu',
      'FLOKI': 'floki',
      'BONK': 'bonk',
      'WIF': 'dogwifcoin',
      'JTO': 'jito-governance-token',
      'PYTH': 'pyth-network',
      'JUP': 'jupiter-exchange-solana',
      'WLD': 'worldcoin-wld',
      'RENDER': 'render-token',
      'FET': 'fetch-ai',
      'AGIX': 'singularitynet',
      'OCEAN': 'ocean-protocol',
      'RNDR': 'render-token',
      'TAO': 'bittensor',
      'AI': 'sleepless-ai',
      'ARKM': 'arkham',
      'PHB': 'phoenix-global',
      'NMR': 'numeraire',
      'CTXC': 'cortex',
      'DBC': 'deepbrain-chain',
      'VXV': 'vectorspace-ai',
      'COTI': 'coti',
      'LPT': 'livepeer',
      'GFT': 'gifto',
      'AGI': 'singularitynet',
      'NMR': 'numeraire',
      'CTXC': 'cortex',
      'DBC': 'deepbrain-chain',
      'VXV': 'vectorspace-ai',
      'COTI': 'coti',
      'LPT': 'livepeer',
      'GFT': 'gifto'
    };

    return mapping[symbol.toUpperCase()] || symbol.toLowerCase();
  }

  // Get trending coins
  async getTrendingCoins(limit: number = 10): Promise<PriceData[]> {
    try {
      const response = await fetch(`${this.baseUrl}/search/trending`);
      if (!response.ok) throw new Error('Failed to fetch trending coins');
      
      const data = await response.json();
      const trendingCoins = data.coins.slice(0, limit);
      
      // Get prices for trending coins
      const coinIds = trendingCoins.map((c: any) => c.item.id).join(',');
      const priceResponse = await fetch(
        `${this.baseUrl}/simple/price?ids=${coinIds}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_market_cap=true`
      );
      
      if (!priceResponse.ok) throw new Error('Failed to fetch trending prices');
      
      const priceData = await priceResponse.json();
      
      return trendingCoins.map((coin: any) => {
        const coinId = coin.item.id;
        const price = priceData[coinId];
        const symbol = coin.item.symbol.toUpperCase();
        
        return {
          symbol,
          price: price.usd,
          change24h: price.usd_24h_change || 0,
          changePercent24h: price.usd_24h_change || 0,
          volume24h: price.usd_24h_vol || 0,
          marketCap: price.usd_market_cap || 0,
          timestamp: Date.now()
        };
      });
    } catch (error) {
      console.error('Error fetching trending coins:', error);
      return [];
    }
  }

  // Get market news/sentiment (mock for now, can integrate with news API)
  async getMarketSentiment(symbol: string): Promise<{ sentiment: 'bullish' | 'bearish' | 'neutral'; score: number }> {
    // This would integrate with a news API in production
    // For now, return based on price action
    try {
      const priceData = await this.getPrice(symbol);
      const score = priceData.changePercent24h;
      
      return {
        sentiment: score > 2 ? 'bullish' : score < -2 ? 'bearish' : 'neutral',
        score: Math.abs(score)
      };
    } catch (error) {
      return { sentiment: 'neutral', score: 0 };
    }
  }
}

export const tradingService = new TradingService();

