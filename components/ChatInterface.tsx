import React, { useState, useEffect, useRef } from 'react';
import { AgentConfig, Message } from '../types';
import { geminiService } from '../services/geminiService';
import { solanaService } from '../services/solanaService';
import { Button } from './ui/Button';
import { Send, RotateCcw, Bot, User, AlertTriangle, Zap, CheckCircle, XCircle, Wallet, ExternalLink, Loader2 } from 'lucide-react';
import { GenerateContentResponse } from '@google/genai';

interface ChatInterfaceProps {
  agent: AgentConfig;
  onClose?: () => void;
  walletKey: string | null;
}

export const ChatInterface: React.FC<ChatInterfaceProps> = ({ agent, onClose, walletKey }) => {
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputValue, setInputValue] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [pendingToolCall, setPendingToolCall] = useState<any>(null);
  const [txStatus, setTxStatus] = useState<'idle' | 'connecting' | 'signing' | 'confirming' | 'success' | 'error'>('idle');
  const [txSignature, setTxSignature] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping, pendingToolCall, txStatus]);

  // Initialize Chat
  useEffect(() => {
    setMessages([]);
    setPendingToolCall(null);
    setTxStatus('idle');
    setTxSignature(null);
    geminiService.startChat(agent, []); 
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [agent.id]);

  const processResponse = (response: GenerateContentResponse) => {
    const text = response.text || "";
    const functionCalls = response.functionCalls;

    if (text) {
        setMessages(prev => [...prev, {
            role: 'model',
            content: text,
            timestamp: Date.now()
        }]);
    }

    if (functionCalls && functionCalls.length > 0) {
        // We only handle the first one for simplicity in this UI
        const fc = functionCalls[0];
        if (fc.name === 'transfer_sol') {
            setPendingToolCall(fc);
        }
    }
  };

  const handleSend = async () => {
    if (!inputValue.trim() || isTyping) return;

    const userMsg: Message = {
      role: 'user',
      content: inputValue,
      timestamp: Date.now()
    };

    setMessages(prev => [...prev, userMsg]);
    setInputValue('');
    setIsTyping(true);

    try {
      const response = await geminiService.sendMessage(userMsg.content);
      processResponse(response);
    } catch (error) {
      const errorMsg: Message = {
        role: 'model',
        content: "Error: Failed to generate response. Please check your API configuration.",
        timestamp: Date.now(),
        isError: true
      };
      setMessages(prev => [...prev, errorMsg]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleApproveTx = async () => {
    if (!pendingToolCall) return;
    
    // 1. Ensure Wallet Connected
    if (!solanaService.isConnected()) {
        setTxStatus('connecting');
        try {
            await solanaService.connect();
        } catch (e) {
            setTxStatus('idle');
            return; // User cancelled connection
        }
    }

    // 2. Execute Transaction
    setTxStatus('signing');
    let signature = "";
    
    try {
        const { recipient, amount } = pendingToolCall.args;
        // Send transaction
        signature = await solanaService.transferSol(recipient, amount);
        setTxSignature(signature);
        
        // 3. Confirm Transaction
        setTxStatus('confirming');
        await solanaService.confirmTransaction(signature);
        
        setTxStatus('success');
        setMessages(prev => [...prev, {
            role: 'system',
            content: `Transaction Confirmed. Signature: ${signature}`,
            timestamp: Date.now()
        }]);

        // Send result back to LLM
        setIsTyping(true);
        
        // Delay closing the card slightly to let user see success state
        setTimeout(async () => {
            const response = await geminiService.sendToolResponse(
                pendingToolCall.id, 
                pendingToolCall.name, 
                `Transaction successful. Signature: ${signature}`
            );
            setPendingToolCall(null);
            setTxStatus('idle');
            setTxSignature(null);
            processResponse(response);
            setIsTyping(false);
        }, 3000);

    } catch (error: any) {
        setTxStatus('error');
        setMessages(prev => [...prev, {
            role: 'system',
            content: `Transaction Failed: ${error.message}`,
            timestamp: Date.now(),
            isError: true
        }]);
        
        // Send error back to LLM
        setIsTyping(true);
        const response = await geminiService.sendToolResponse(
            pendingToolCall.id, 
            pendingToolCall.name, 
            `Transaction failed. Error: ${error.message}`
        );
        setPendingToolCall(null);
        setTxStatus('idle');
        processResponse(response);
        setIsTyping(false);
    } 
  };

  const handleRejectTx = async () => {
    if (!pendingToolCall) return;
    
    setPendingToolCall(null);
    setTxStatus('idle');
    setMessages(prev => [...prev, {
        role: 'system',
        content: `Transaction Request Rejected by User.`,
        timestamp: Date.now()
    }]);

    setIsTyping(true);
    try {
        const response = await geminiService.sendToolResponse(
            pendingToolCall.id, 
            pendingToolCall.name, 
            `User rejected the transaction request.`
        );
        processResponse(response);
    } finally {
        setIsTyping(false);
    }
  };

  const handleReset = () => {
    setMessages([]);
    setPendingToolCall(null);
    setTxStatus('idle');
    setTxSignature(null);
    geminiService.startChat(agent, []);
  };

  return (
    <div className="flex flex-col h-full bg-gray-950 relative">
      {/* Header */}
      <div className="flex items-center justify-between px-6 py-4 border-b border-gray-800 bg-gray-900/50 backdrop-blur-md z-10">
        <div className="flex items-center gap-3">
           <div className="h-10 w-10 rounded-full bg-gradient-to-tr from-primary-600 to-purple-600 flex items-center justify-center text-white shadow-lg shadow-primary-900/50">
             <Bot size={20} />
           </div>
           <div>
             <h2 className="font-bold text-white text-sm lg:text-base">{agent.name}</h2>
             <div className="flex items-center gap-2">
                <span className="text-xs text-gray-400 font-mono">{agent.model}</span>
                <span className="h-1 w-1 rounded-full bg-gray-600"></span>
                <span className="text-xs text-primary-400">Active</span>
                {agent.enableSolana && (
                     <>
                        <span className="flex items-center gap-1 text-[10px] bg-purple-900/50 text-purple-300 px-1.5 py-0.5 rounded border border-purple-800">
                            <Zap size={10} /> SOL
                        </span>
                        <span className={`flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded border transition-colors ${
                            walletKey 
                            ? 'bg-green-900/20 border-green-800 text-green-400' 
                            : 'bg-gray-800 border-gray-700 text-gray-500'
                        }`}>
                            <Wallet size={10} /> {walletKey ? 'Connected' : 'Disconnected'}
                        </span>
                     </>
                )}
             </div>
           </div>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" onClick={handleReset} icon={<RotateCcw size={16} />}>
            Reset
          </Button>
          {onClose && (
            <Button variant="secondary" size="sm" onClick={onClose}>
              Close
            </Button>
          )}
        </div>
      </div>

      {/* Chat Area */}
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6">
        {messages.length === 0 && !pendingToolCall && (
          <div className="flex flex-col items-center justify-center h-full text-gray-600 space-y-4 opacity-60">
            <Bot size={48} className="mb-2" />
            <p className="text-sm">Start a conversation to test {agent.name}</p>
            {agent.enableSolana && <p className="text-xs text-purple-400">Solana Actions Enabled</p>}
            <div className="flex gap-2 flex-wrap justify-center">
               {agent.examples.slice(0,2).map((ex, i) => (
                  <button 
                    key={i} 
                    className="px-3 py-1 rounded-full border border-gray-700 text-xs hover:bg-gray-800 transition-colors"
                    onClick={() => {
                      setInputValue(ex.input);
                    }}
                  >
                    "{ex.input.slice(0, 25)}..."
                  </button>
               ))}
            </div>
          </div>
        )}

        {messages.map((msg, idx) => (
          <div key={idx} className={`flex w-full ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`flex max-w-[85%] lg:max-w-[70%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'} gap-3`}>
              
              {/* Avatar */}
              <div className={`flex-shrink-0 h-8 w-8 rounded-full flex items-center justify-center ${msg.role === 'user' ? 'bg-gray-700' : msg.role === 'system' ? 'bg-gray-800 text-gray-400' : 'bg-primary-900/30 text-primary-400'}`}>
                {msg.role === 'user' ? <User size={16} /> : msg.role === 'system' ? <Zap size={14} /> : <Bot size={16} />}
              </div>

              {/* Bubble */}
              <div 
                className={`px-4 py-3 rounded-2xl text-sm leading-relaxed shadow-md ${
                  msg.role === 'user' 
                  ? 'bg-primary-600 text-white rounded-tr-none' 
                  : msg.role === 'system'
                    ? 'bg-gray-900 border border-gray-800 text-gray-400 font-mono text-xs'
                  : msg.isError 
                    ? 'bg-red-900/20 border border-red-800 text-red-200 rounded-tl-none'
                    : 'bg-gray-800 border border-gray-700 text-gray-200 rounded-tl-none'
                }`}
              >
                {msg.isError && <div className="flex items-center gap-2 mb-1 font-bold text-xs uppercase tracking-wider"><AlertTriangle size={12}/> Error</div>}
                <div className="whitespace-pre-wrap break-words prose prose-invert max-w-none">
                  {msg.content.split('\n').map((line, idx) => {
                    // Enhanced formatting for trading data
                    if (line.includes('💰') || line.includes('📊') || line.includes('📈') || line.includes('📉') || line.includes('💵')) {
                      return <div key={idx} className="font-semibold text-primary-300 my-1">{line}</div>;
                    }
                    if (line.startsWith('**') && line.endsWith('**')) {
                      return <div key={idx} className="font-bold text-white mt-3 mb-2 text-base">{line.replace(/\*\*/g, '')}</div>;
                    }
                    if (line.startsWith('- ')) {
                      return <div key={idx} className="ml-4 text-gray-300 my-0.5">{line}</div>;
                    }
                    if (line.match(/^\d+\.\s/)) {
                      return <div key={idx} className="ml-2 text-gray-300 my-1">{line}</div>;
                    }
                    return <div key={idx}>{line}</div>;
                  })}
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Pending Transaction UI */}
        {pendingToolCall && (
             <div className="flex w-full justify-start">
                <div className="flex max-w-[90%] md:max-w-[60%] flex-row gap-3">
                     <div className="flex-shrink-0 h-8 w-8 rounded-full bg-purple-900/30 text-purple-400 flex items-center justify-center">
                         <Zap size={16} />
                     </div>
                     <div className="w-full bg-gray-900 border border-purple-500/30 rounded-xl overflow-hidden shadow-lg shadow-purple-900/10 animate-in fade-in slide-in-from-bottom-2">
                         <div className="bg-purple-900/20 px-4 py-2 border-b border-purple-500/20 flex items-center justify-between">
                             <span className="text-xs font-bold text-purple-300 uppercase tracking-wider">Transaction Request</span>
                             <span className="text-[10px] text-purple-400 font-mono">Devnet</span>
                         </div>
                         
                         {txStatus === 'success' ? (
                            <div className="p-6 flex flex-col items-center justify-center animate-in fade-in zoom-in duration-300">
                                <div className="h-12 w-12 bg-green-500/20 rounded-full flex items-center justify-center text-green-400 mb-3">
                                    <CheckCircle size={24} />
                                </div>
                                <h3 className="text-white font-bold text-lg">Confirmed</h3>
                                <p className="text-gray-400 text-xs mb-4">Transaction successfully verified.</p>
                                
                                <a 
                                   href={`https://explorer.solana.com/tx/${txSignature}?cluster=devnet`} 
                                   target="_blank" 
                                   rel="noreferrer"
                                   className="flex items-center gap-2 text-white bg-gray-800 hover:bg-gray-700 px-4 py-2 rounded-lg border border-gray-700 transition-all text-xs font-medium"
                                >
                                    View on Explorer <ExternalLink size={12} />
                                </a>
                            </div>
                         ) : (
                             <div className="p-4 space-y-3">
                                 <div className="flex justify-between items-center">
                                     <span className="text-gray-400 text-sm">Amount</span>
                                     <span className="text-xl font-bold text-white">{pendingToolCall.args.amount} SOL</span>
                                 </div>
                                 <div>
                                     <div className="text-gray-400 text-xs mb-1">Recipient</div>
                                     <div className="text-xs font-mono bg-gray-950 p-2 rounded border border-gray-800 text-gray-300 break-all">
                                         {pendingToolCall.args.recipient}
                                     </div>
                                 </div>
                                 
                                 {txStatus === 'error' && (
                                     <div className="text-xs text-red-400 flex items-center gap-1 p-2 bg-red-900/20 rounded border border-red-900/50">
                                         <AlertTriangle size={12} /> Transaction Failed
                                     </div>
                                 )}
                                 
                                 <div className="flex gap-2 pt-2">
                                     <Button 
                                        variant="primary" 
                                        className="w-full !bg-purple-600 hover:!bg-purple-500 relative"
                                        onClick={handleApproveTx}
                                        disabled={txStatus !== 'idle' && txStatus !== 'error'}
                                    >
                                        {txStatus === 'signing' ? (
                                            <>
                                                <Loader2 className="animate-spin mr-2" size={14}/> Check Wallet
                                            </>
                                        ) : txStatus === 'confirming' ? (
                                            <>
                                                <Loader2 className="animate-spin mr-2" size={14}/> Confirming...
                                            </>
                                        ) : !solanaService.isConnected() ? (
                                            'Connect & Sign'
                                        ) : (
                                            'Approve & Sign'
                                        )}
                                    </Button>
                                     <Button 
                                        variant="secondary" 
                                        className="w-full"
                                        onClick={handleRejectTx}
                                        disabled={txStatus !== 'idle' && txStatus !== 'error'}
                                    >
                                        Reject
                                    </Button>
                                 </div>
                                 {txStatus === 'confirming' && (
                                     <p className="text-[10px] text-center text-purple-300 animate-pulse">
                                         Waiting for blockchain confirmation...
                                     </p>
                                 )}
                             </div>
                         )}
                     </div>
                </div>
             </div>
        )}

        {isTyping && (
          <div className="flex w-full justify-start">
             <div className="flex max-w-[80%] flex-row gap-3">
              <div className="flex-shrink-0 h-8 w-8 rounded-full bg-primary-900/30 text-primary-400 flex items-center justify-center">
                <Bot size={16} />
              </div>
              <div className="px-4 py-3 rounded-2xl rounded-tl-none bg-gray-800 border border-gray-700 flex items-center gap-1">
                <span className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }}></span>
                <span className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }}></span>
                <span className="w-2 h-2 bg-gray-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }}></span>
              </div>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 lg:p-6 bg-gray-900/80 backdrop-blur-md border-t border-gray-800">
        <div className="relative flex items-center max-w-4xl mx-auto">
          <textarea
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder={`Message ${agent.name}...`}
            disabled={!!pendingToolCall}
            className="w-full bg-gray-950 border border-gray-700 rounded-xl pl-4 pr-12 py-3 text-white placeholder-gray-500 focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none shadow-inner disabled:opacity-50 disabled:cursor-not-allowed"
            rows={1}
            style={{ minHeight: '50px', maxHeight: '150px' }}
          />
          <button 
            onClick={handleSend}
            disabled={!inputValue.trim() || isTyping || !!pendingToolCall}
            className="absolute right-2 p-2 bg-primary-600 hover:bg-primary-500 text-white rounded-lg transition-colors disabled:opacity-50 disabled:bg-gray-700"
          >
            <Send size={18} />
          </button>
        </div>
        <div className="text-center mt-2">
            <p className="text-[10px] text-gray-600">AI can make mistakes. Review generated code and facts.</p>
        </div>
      </div>
    </div>
  );
};