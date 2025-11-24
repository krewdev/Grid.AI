
export enum ModelType {
  FLASH = 'gemini-2.5-flash',
  PRO = 'gemini-3-pro-preview',
  FLASH_LITE = 'gemini-flash-lite-latest'
}

export interface Message {
  role: 'user' | 'model' | 'system';
  content: string;
  timestamp: number;
  isError?: boolean;
  // For tool calls
  toolCalls?: any[]; 
  toolResponse?: any;
}

export interface AgentConfig {
  id: string;
  name: string;
  description: string;
  model: ModelType;
  systemInstruction: string;
  temperature: number;
  topK: number;
  topP: number;
  createdAt: number;
  updatedAt: number;
  version: number; // For tracking updates
  // Capabilities
  enableSolana: boolean;
  solanaReceiver?: string; // Optional default recipient address
  // Few-shot examples
  examples: { input: string; output: string }[];
}

export interface AgentPackage {
  schemaVersion: string;
  exportedAt: string;
  agent: AgentConfig;
  dependencies: string[];
}

export interface ChatSession {
  id: string;
  agentId: string;
  messages: Message[];
  updatedAt: number;
}

export interface WalletState {
  connected: boolean;
  publicKey: string | null;
}
