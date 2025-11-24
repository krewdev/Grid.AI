
import { GoogleGenAI, Chat, GenerateContentResponse, Content, FunctionDeclaration, Type, Tool } from "@google/genai";
import { AgentConfig, Message } from "../types";
import { tradingService } from "./tradingService";
import { onChainService } from "./onChainService";

const transferSolTool: FunctionDeclaration = {
  name: "transfer_sol",
  description: "Send SOL (Solana) cryptocurrency to a specific wallet address. Only use this when the user explicitly asks to send money/SOL.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      recipient: {
        type: Type.STRING,
        description: "The Solana wallet address of the recipient."
      },
      amount: {
        type: Type.NUMBER,
        description: "The amount of SOL to send."
      }
    },
    required: ["recipient", "amount"]
  }
};

const getPriceTool: FunctionDeclaration = {
  name: "get_price",
  description: "Get the current price, 24h change, volume, and market data for a cryptocurrency. Use this when the user asks about price, market data, or current value of a coin.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      symbol: {
        type: Type.STRING,
        description: "The cryptocurrency symbol (e.g., BTC, ETH, SOL, DOGE)."
      }
    },
    required: ["symbol"]
  }
};

const getPricesTool: FunctionDeclaration = {
  name: "get_prices",
  description: "Get current prices for multiple cryptocurrencies at once. Use this when the user asks about multiple coins or wants to compare prices.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      symbols: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "Array of cryptocurrency symbols (e.g., ['BTC', 'ETH', 'SOL'])."
      }
    },
    required: ["symbols"]
  }
};

const analyzeMarketTool: FunctionDeclaration = {
  name: "analyze_market",
  description: "Perform comprehensive technical analysis on a cryptocurrency including indicators (RSI, MACD, SMA), support/resistance levels, trend analysis, and trading recommendations. Use this when the user asks for analysis, trading signals, or market insights.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      symbol: {
        type: Type.STRING,
        description: "The cryptocurrency symbol to analyze (e.g., BTC, ETH, SOL)."
      }
    },
    required: ["symbol"]
  }
};

const getTechnicalIndicatorsTool: FunctionDeclaration = {
  name: "get_technical_indicators",
  description: "Get detailed technical indicators (RSI, MACD, moving averages, volume analysis) for a cryptocurrency. Use this for technical analysis requests.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      symbol: {
        type: Type.STRING,
        description: "The cryptocurrency symbol (e.g., BTC, ETH, SOL)."
      }
    },
    required: ["symbol"]
  }
};

const calculatePositionSizeTool: FunctionDeclaration = {
  name: "calculate_position_size",
  description: "Calculate optimal position size based on risk management principles. Use this when the user wants to know how much to invest based on their risk tolerance and stop loss.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      accountBalance: {
        type: Type.NUMBER,
        description: "Total account balance in USD."
      },
      riskPercent: {
        type: Type.NUMBER,
        description: "Percentage of account to risk (typically 1-5%)."
      },
      entryPrice: {
        type: Type.NUMBER,
        description: "Entry price for the trade."
      },
      stopLossPrice: {
        type: Type.NUMBER,
        description: "Stop loss price level."
      }
    },
    required: ["accountBalance", "riskPercent", "entryPrice", "stopLossPrice"]
  }
};

const getTrendingCoinsTool: FunctionDeclaration = {
  name: "get_trending_coins",
  description: "Get a list of currently trending cryptocurrencies with their price data. Use this when the user asks about trending coins, hot picks, or what's moving in the market.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      limit: {
        type: Type.NUMBER,
        description: "Number of trending coins to return (default: 10, max: 20)."
      }
    },
    required: []
  }
};

const getMarketSentimentTool: FunctionDeclaration = {
  name: "get_market_sentiment",
  description: "Get market sentiment analysis for a cryptocurrency based on price action and market data. Use this when the user asks about sentiment, market mood, or bullish/bearish outlook.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      symbol: {
        type: Type.STRING,
        description: "The cryptocurrency symbol (e.g., BTC, ETH, SOL)."
      }
    },
    required: ["symbol"]
  }
};

const scanArbitrageOpportunitiesTool: FunctionDeclaration = {
  name: "scan_arbitrage_opportunities",
  description: "Scan the Solana blockchain for profitable arbitrage opportunities across DEXes. Detects price differences that can be exploited for profit. Use this when the user asks about arbitrage, profitable trades, or on-chain opportunities.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      minProfitPercent: {
        type: Type.NUMBER,
        description: "Minimum profit percentage to consider (default: 0.5%)."
      },
      maxOpportunities: {
        type: Type.NUMBER,
        description: "Maximum number of opportunities to return (default: 10)."
      }
    },
    required: []
  }
};

const detectArbitrageTool: FunctionDeclaration = {
  name: "detect_arbitrage",
  description: "Detect arbitrage opportunity between two specific tokens. Analyzes price differences across DEXes for a specific token pair.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      tokenA: {
        type: Type.STRING,
        description: "First token symbol (e.g., SOL, USDC, BTC)."
      },
      tokenB: {
        type: Type.STRING,
        description: "Second token symbol (e.g., SOL, USDC, BTC)."
      },
      amount: {
        type: Type.NUMBER,
        description: "Amount to trade in smallest unit (optional, defaults to 1 SOL worth)."
      }
    },
    required: ["tokenA", "tokenB"]
  }
};

const detectMultiHopArbitrageTool: FunctionDeclaration = {
  name: "detect_multi_hop_arbitrage",
  description: "Detect multi-hop arbitrage opportunities (e.g., SOL -> USDC -> USDT -> SOL). Finds profitable round-trip trades through multiple tokens.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      tokens: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: "Array of token symbols for the arbitrage route (e.g., ['SOL', 'USDC', 'USDT', 'SOL'])."
      },
      amount: {
        type: Type.NUMBER,
        description: "Starting amount in smallest unit (optional)."
      }
    },
    required: ["tokens"]
  }
};

const detectSandwichOpportunityTool: FunctionDeclaration = {
  name: "detect_sandwich_opportunity",
  description: "Detect sandwich attack opportunities - profitable front-running and back-running of pending transactions. Advanced MEV detection.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      baseToken: {
        type: Type.STRING,
        description: "Base token symbol (e.g., SOL)."
      },
      quoteToken: {
        type: Type.STRING,
        description: "Quote token symbol (e.g., USDC)."
      },
      targetAmount: {
        type: Type.NUMBER,
        description: "Target transaction amount."
      },
      targetPrice: {
        type: Type.NUMBER,
        description: "Target transaction price."
      }
    },
    required: ["baseToken", "quoteToken"]
  }
};

const detectMEVOpportunitiesTool: FunctionDeclaration = {
  name: "detect_mev_opportunities",
  description: "Detect MEV (Maximal Extractable Value) opportunities including front-running, back-running, and liquidation opportunities on Solana.",
  parameters: {
    type: Type.OBJECT,
    properties: {},
    required: []
  }
};

const executeArbitrageTool: FunctionDeclaration = {
  name: "execute_arbitrage",
  description: "Execute a detected arbitrage opportunity. Requires wallet connection and user approval. Only use when user explicitly requests to execute an opportunity.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      opportunityId: {
        type: Type.STRING,
        description: "ID or index of the opportunity to execute."
      },
      tokenA: {
        type: Type.STRING,
        description: "First token in the arbitrage pair."
      },
      tokenB: {
        type: Type.STRING,
        description: "Second token in the arbitrage pair."
      }
    },
    required: ["tokenA", "tokenB"]
  }
};

class GeminiService {
  private client: GoogleGenAI;
  private chatSession: Chat | null = null;
  private pendingToolCalls: Map<string, any> = new Map();

  constructor() {
    const apiKey = process.env.API_KEY;
    if (!apiKey) {
      console.error("API Key is missing!");
    }
    this.client = new GoogleGenAI({ apiKey: apiKey || 'dummy-key-for-dev' });
  }

  // Execute trading tool calls
  async executeToolCall(functionName: string, args: any): Promise<any> {
    try {
      switch (functionName) {
        case 'get_price':
          return await tradingService.getPrice(args.symbol);
        
        case 'get_prices':
          return await tradingService.getPrices(args.symbols);
        
        case 'analyze_market':
          return await tradingService.analyzeMarket(args.symbol);
        
        case 'get_technical_indicators':
          return await tradingService.calculateIndicators(args.symbol);
        
        case 'calculate_position_size':
          return tradingService.calculatePositionSize(
            args.accountBalance,
            args.riskPercent,
            args.entryPrice,
            args.stopLossPrice
          );
        
        case 'get_trending_coins':
          return await tradingService.getTrendingCoins(args.limit || 10);
        
        case 'get_market_sentiment':
          return await tradingService.getMarketSentiment(args.symbol);
        
        case 'scan_arbitrage_opportunities':
          return await onChainService.scanArbitrageOpportunities(
            args.minProfitPercent || 0.5,
            args.maxOpportunities || 10
          );
        
        case 'detect_arbitrage':
          return await onChainService.detectArbitrage(
            args.tokenA,
            args.tokenB,
            args.amount
          );
        
        case 'detect_multi_hop_arbitrage':
          return await onChainService.detectMultiHopArbitrage(
            args.tokens,
            args.amount
          );
        
        case 'detect_sandwich_opportunity':
          return await onChainService.detectSandwichOpportunity(
            { base: args.baseToken, quote: args.quoteToken },
            args.targetAmount || 1000000,
            args.targetPrice || 0
          );
        
        case 'detect_mev_opportunities':
          return await onChainService.detectMEVOpportunities();
        
        case 'execute_arbitrage':
          // This requires user approval, so we'll return a pending action
          return {
            pending: true,
            message: 'Arbitrage execution requires wallet approval',
            tokenA: args.tokenA,
            tokenB: args.tokenB
          };
        
        default:
          throw new Error(`Unknown tool: ${functionName}`);
      }
    } catch (error: any) {
      console.error(`Error executing tool ${functionName}:`, error);
      return { error: error.message || 'Tool execution failed' };
    }
  }

  async optimizeSystemInstruction(instruction: string): Promise<string> {
    try {
      const response = await this.client.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: `You are an expert Prompt Engineer. 
        Analyze the following system instruction for an LLM and rewrite it to be more precise, robust, and effective.
        Retain the core intent but improve clarity and guardrails.
        
        Original Instruction: "${instruction}"
        
        Return ONLY the optimized instruction text, no explanations.`,
      });
      return response.text?.trim() || instruction;
    } catch (error) {
      console.error("Optimization failed:", error);
      return instruction; // Fallback
    }
  }

  startChat(agent: AgentConfig, previousHistory: Message[] = []) {
    const history: Content[] = [];

    // 1. Add few-shot examples
    agent.examples.forEach(ex => {
      history.push({ role: 'user', parts: [{ text: ex.input }] });
      history.push({ role: 'model', parts: [{ text: ex.output }] });
    });

    // 2. Append actual conversation history
    previousHistory.forEach(msg => {
       if (msg.role !== 'system') {
         const parts: any[] = [];
         if (msg.content) parts.push({ text: msg.content });
         // Note: Complex history reconstruction with toolCalls is omitted for brevity 
         // in this demo, as we usually start fresh sessions in playground.
         history.push({ role: msg.role, parts: parts });
       }
    });

    const tools: Tool[] = [];
    let systemInstruction = agent.systemInstruction;

    // Always add trading tools for trading agents
    const tradingTools = [
      getPriceTool,
      getPricesTool,
      analyzeMarketTool,
      getTechnicalIndicatorsTool,
      calculatePositionSizeTool,
      getTrendingCoinsTool,
      getMarketSentimentTool
    ];
    
    // Add on-chain opportunity detection tools
    const onChainTools = [
      scanArbitrageOpportunitiesTool,
      detectArbitrageTool,
      detectMultiHopArbitrageTool,
      detectSandwichOpportunityTool,
      detectMEVOpportunitiesTool,
      executeArbitrageTool
    ];
    
    tools.push({ functionDeclarations: [...tradingTools, ...onChainTools] });
    
    // Inject trading capabilities context
    systemInstruction += `\n\n[System Capabilities - Trading]: You are equipped with powerful trading tools:
    - get_price: Get current price and market data for any cryptocurrency
    - get_prices: Get prices for multiple cryptocurrencies at once
    - analyze_market: Comprehensive technical analysis with indicators, support/resistance, and recommendations
    - get_technical_indicators: Detailed technical indicators (RSI, MACD, SMA, volume analysis)
    - calculate_position_size: Risk management and position sizing calculations
    - get_trending_coins: Discover trending cryptocurrencies
    - get_market_sentiment: Market sentiment analysis
    
    [System Capabilities - On-Chain Opportunity Detection]: You have advanced on-chain detection capabilities:
    - scan_arbitrage_opportunities: Scan Solana blockchain for profitable arbitrage opportunities across DEXes
    - detect_arbitrage: Detect arbitrage between two specific tokens
    - detect_multi_hop_arbitrage: Find multi-hop arbitrage routes (e.g., SOL->USDC->USDT->SOL)
    - detect_sandwich_opportunity: Detect sandwich attack opportunities (front-run + back-run)
    - detect_mev_opportunities: Detect MEV opportunities (front-running, back-running, liquidations)
    - execute_arbitrage: Execute detected arbitrage opportunities (requires user approval)
    
    Always proactively scan for profitable on-chain opportunities when users ask about trading, arbitrage, or MEV. 
    Provide detailed analysis of opportunities including profit estimates, risk levels, and execution requirements.
    Always warn users about risks before executing any on-chain trades.`;

    if (agent.enableSolana) {
      tools.push({ functionDeclarations: [transferSolTool] });
      
      // Inject capabilities context
      systemInstruction += `\n\n[System Capability]: You have the ability to initiate Solana blockchain transactions using the 'transfer_sol' tool. Use it when the user requests to send funds.`;
      
      // Inject default receiver context if available
      if (agent.solanaReceiver) {
          systemInstruction += `\n[Wallet Info]: Your default associated wallet address (e.g. for accepting donations or payments) is: ${agent.solanaReceiver}. If the user implies sending money to 'you', 'the agent', or 'the store', use this address as the recipient.`;
      }
    }

    this.chatSession = this.client.chats.create({
      model: agent.model,
      history: history,
      config: {
        systemInstruction: systemInstruction,
        temperature: agent.temperature,
        topK: agent.topK,
        topP: agent.topP,
        tools: tools.length > 0 ? tools : undefined
      }
    });
  }

  async sendMessage(text: string): Promise<GenerateContentResponse> {
    if (!this.chatSession) {
      throw new Error("Chat session not initialized");
    }
    try {
      const result: GenerateContentResponse = await this.chatSession.sendMessage({ message: text });
      
      // Auto-execute trading tool calls (not Solana transfers or arbitrage execution - those need user approval)
      if (result.functionCalls && result.functionCalls.length > 0) {
        const tradingToolCalls = result.functionCalls.filter(
          fc => fc.name !== 'transfer_sol' && 
                fc.name !== 'execute_arbitrage' && (
            fc.name.startsWith('get_') || 
            fc.name === 'analyze_market' || 
            fc.name === 'get_technical_indicators' || 
            fc.name === 'calculate_position_size' ||
            fc.name.startsWith('detect_') ||
            fc.name.startsWith('scan_')
          )
        );

        if (tradingToolCalls.length > 0) {
          // Execute all trading tool calls in parallel
          const toolResults = await Promise.all(
            tradingToolCalls.map(async (fc) => {
              const result = await this.executeToolCall(fc.name, fc.args);
              return {
                id: fc.id,
                name: fc.name,
                response: result
              };
            })
          );

          // Send tool responses back to the model
          const toolResponse = await this.chatSession.sendMessage({
            message: [{
              toolResponse: {
                functionResponses: toolResults.map(tr => ({
                  id: tr.id,
                  name: tr.name,
                  response: { result: tr.response }
                }))
              }
            }]
          });

          return toolResponse;
        }
      }
      
      return result;
    } catch (error: any) {
      console.error("Gemini API Error:", error);
      throw new Error(error.message || "Failed to generate response");
    }
  }

  async sendToolResponse(toolCallId: string, functionName: string, responseResult: any): Promise<GenerateContentResponse> {
    if (!this.chatSession) {
      throw new Error("Chat session not initialized");
    }
    
    // Properly construct the tool response part
    const response = await this.chatSession.sendMessage({
        message: [{
            toolResponse: {
                functionResponses: [{
                    id: toolCallId,
                    name: functionName,
                    response: { result: responseResult }
                }]
            }
        }]
    });

    return response;
  }
}

export const geminiService = new GeminiService();
