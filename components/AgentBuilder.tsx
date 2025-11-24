
import React, { useState, useEffect } from 'react';
import { AgentConfig, ModelType } from '../types';
import { Button } from './ui/Button';
import { Save, Wand2, Trash2, Plus, X, Play, Zap, GitBranch, Wallet, TrendingUp } from 'lucide-react';
import { geminiService } from '../services/geminiService';
import { WORLD_CLASS_TRADING_AGENT } from '../constants';

interface AgentBuilderProps {
  initialAgent?: AgentConfig;
  onSave: (agent: AgentConfig) => void;
  onTest: (agent: AgentConfig) => void;
  onCancel: () => void;
}

export const AgentBuilder: React.FC<AgentBuilderProps> = ({ initialAgent, onSave, onTest, onCancel }) => {
  const [formData, setFormData] = useState<AgentConfig>(initialAgent || {
    id: crypto.randomUUID(),
    name: '',
    description: '',
    model: ModelType.FLASH,
    systemInstruction: '',
    temperature: 0.7,
    topK: 40,
    topP: 0.95,
    version: 1,
    enableSolana: false,
    solanaReceiver: '',
    createdAt: Date.now(),
    updatedAt: Date.now(),
    examples: []
  });

  const [isOptimizing, setIsOptimizing] = useState(false);

  const handleChange = (field: keyof AgentConfig, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleAddExample = () => {
    setFormData(prev => ({
      ...prev,
      examples: [...prev.examples, { input: '', output: '' }]
    }));
  };

  const handleRemoveExample = (index: number) => {
    setFormData(prev => ({
      ...prev,
      examples: prev.examples.filter((_, i) => i !== index)
    }));
  };

  const handleExampleChange = (index: number, field: 'input' | 'output', value: string) => {
    const newExamples = [...formData.examples];
    newExamples[index] = { ...newExamples[index], [field]: value };
    setFormData(prev => ({ ...prev, examples: newExamples }));
  };

  const handleOptimize = async () => {
    if (!formData.systemInstruction) return;
    setIsOptimizing(true);
    try {
      const optimized = await geminiService.optimizeSystemInstruction(formData.systemInstruction);
      setFormData(prev => ({ ...prev, systemInstruction: optimized }));
    } catch (e) {
      console.error(e);
    } finally {
      setIsOptimizing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-6 lg:p-10 pb-24">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-3xl font-bold text-white tracking-tight">
            {initialAgent ? 'Edit Agent' : 'Create New Agent'}
          </h1>
          <p className="text-gray-400 mt-2">Define the persona, constraints, and capabilities of your mini LLM.</p>
        </div>
        <div className="flex gap-3">
          {!initialAgent && (
            <Button 
              variant="secondary" 
              onClick={() => {
                const tradingAgent: AgentConfig = {
                  ...WORLD_CLASS_TRADING_AGENT,
                  id: crypto.randomUUID(),
                  createdAt: Date.now(),
                  updatedAt: Date.now()
                };
                setFormData(tradingAgent);
              }}
              icon={<TrendingUp size={16}/>}
            >
              Load Trading Agent
            </Button>
          )}
          <Button variant="secondary" onClick={onCancel}>Cancel</Button>
          <Button 
             onClick={() => onTest(formData)}
             variant="secondary"
             icon={<Play size={16}/>}
          >
            Test in Playground
          </Button>
          <Button 
            onClick={() => onSave({...formData, updatedAt: Date.now()})} 
            icon={<Save size={18} />}
          >
            Save Agent
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Left Column: Core Info */}
        <div className="lg:col-span-2 space-y-8">
          
          {/* Identity Section */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-6 backdrop-blur-sm">
            <h2 className="text-lg font-semibold text-white mb-4 border-b border-gray-800 pb-2">Identity</h2>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Name</label>
                <input 
                  type="text" 
                  className="w-full bg-gray-950 border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                  placeholder="e.g. Solana Trader Bot"
                  value={formData.name}
                  onChange={(e) => handleChange('name', e.target.value)}
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-1">Description</label>
                <input 
                  type="text" 
                  className="w-full bg-gray-950 border border-gray-700 rounded-lg px-4 py-2.5 text-white focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
                  placeholder="Short summary of what this agent does..."
                  value={formData.description}
                  onChange={(e) => handleChange('description', e.target.value)}
                />
              </div>
            </div>
          </div>

          {/* System Instruction Section */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-6 backdrop-blur-sm relative overflow-hidden">
            <div className="flex justify-between items-center mb-4 border-b border-gray-800 pb-2">
              <h2 className="text-lg font-semibold text-white">System Instructions</h2>
              <Button 
                size="sm" 
                variant="ghost" 
                className="text-primary-400 hover:text-primary-300"
                icon={<Wand2 size={14}/>}
                onClick={handleOptimize}
                isLoading={isOptimizing}
                disabled={!formData.systemInstruction}
              >
                Magic Optimize
              </Button>
            </div>
            <p className="text-xs text-gray-500 mb-3">
              The core brain of your agent. Be specific about tone, constraints, and formatting.
            </p>
            <textarea 
              className="w-full h-64 bg-gray-950 border border-gray-700 rounded-lg p-4 text-white font-mono text-sm leading-relaxed focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all resize-none"
              placeholder="You are a helpful assistant. When asked to send money, confirm the amount and recipient first..."
              value={formData.systemInstruction}
              onChange={(e) => handleChange('systemInstruction', e.target.value)}
            />
          </div>

          {/* Few-Shot Learning Section */}
          <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-6 backdrop-blur-sm">
             <div className="flex justify-between items-center mb-4 border-b border-gray-800 pb-2">
              <h2 className="text-lg font-semibold text-white">Few-Shot Examples</h2>
              <Button 
                size="sm" 
                variant="secondary"
                icon={<Plus size={14}/>}
                onClick={handleAddExample}
              >
                Add Example
              </Button>
            </div>
            <p className="text-xs text-gray-500 mb-4">
              Teach the model by providing examples of ideal inputs and outputs.
            </p>
            
            <div className="space-y-4">
              {formData.examples.map((ex, idx) => (
                <div key={idx} className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 bg-gray-950/50 rounded-lg border border-gray-800 relative group">
                  <button 
                    onClick={() => handleRemoveExample(idx)}
                    className="absolute top-2 right-2 p-1 text-gray-600 hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                  >
                    <Trash2 size={14} />
                  </button>
                  <div>
                    <label className="text-xs font-mono text-gray-500 uppercase mb-1 block">User Input</label>
                    <textarea 
                      rows={3}
                      className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-sm text-gray-300 focus:border-primary-500 focus:outline-none"
                      value={ex.input}
                      onChange={(e) => handleExampleChange(idx, 'input', e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-mono text-gray-500 uppercase mb-1 block">Model Output</label>
                    <textarea 
                      rows={3}
                      className="w-full bg-gray-900 border border-gray-700 rounded-md p-2 text-sm text-gray-300 focus:border-primary-500 focus:outline-none"
                      value={ex.output}
                      onChange={(e) => handleExampleChange(idx, 'output', e.target.value)}
                    />
                  </div>
                </div>
              ))}
              {formData.examples.length === 0 && (
                <div className="text-center py-8 text-gray-600 italic border border-dashed border-gray-800 rounded-lg">
                  No examples added yet.
                </div>
              )}
            </div>
          </div>

        </div>

        {/* Right Column: Settings */}
        <div className="space-y-6">
          <div className="bg-gray-900/50 border border-gray-800 rounded-xl p-6 backdrop-blur-sm sticky top-6">
            <h2 className="text-lg font-semibold text-white mb-4 border-b border-gray-800 pb-2">Configuration</h2>
            
            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Model</label>
                <select 
                  className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white focus:ring-2 focus:ring-primary-500"
                  value={formData.model}
                  onChange={(e) => handleChange('model', e.target.value)}
                >
                  <option value={ModelType.FLASH}>Gemini 2.5 Flash (Fastest)</option>
                  <option value={ModelType.PRO}>Gemini 2.5 Pro (Smartest)</option>
                  <option value={ModelType.FLASH_LITE}>Gemini Flash Lite (Cheapest)</option>
                </select>
              </div>
              
              {/* Version Control */}
              <div>
                 <div className="flex justify-between mb-2">
                    <label className="text-sm font-medium text-gray-400 flex items-center gap-2">
                        <GitBranch size={14} /> Version
                    </label>
                    <span className="text-xs text-gray-500">v{formData.version || 1}.0</span>
                 </div>
                 <div className="flex gap-2">
                    <input 
                      type="number" 
                      min="1"
                      className="w-full bg-gray-950 border border-gray-700 rounded-lg px-3 py-2 text-white focus:ring-2 focus:ring-primary-500"
                      value={formData.version || 1}
                      onChange={(e) => handleChange('version', parseInt(e.target.value))}
                    />
                    <Button 
                       type="button"
                       variant="secondary" 
                       onClick={() => handleChange('version', (formData.version || 1) + 1)}
                       title="Bump Version"
                    >
                        +1
                    </Button>
                 </div>
                 <p className="text-xs text-gray-500 mt-1">Increment this when releasing updates.</p>
              </div>

              {/* Capabilities */}
              <div className={`p-4 bg-gray-950 rounded-lg border transition-all ${formData.enableSolana ? 'border-primary-600/50 ring-1 ring-primary-900' : 'border-gray-800'}`}>
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-2">
                    <Zap className={formData.enableSolana ? "text-primary-400" : "text-gray-600"} size={16} />
                    <label className="text-sm font-medium text-gray-200">Solana Capabilities</label>
                  </div>
                  <input 
                    type="checkbox" 
                    className="h-4 w-4 rounded border-gray-700 text-primary-600 focus:ring-primary-500 bg-gray-900 cursor-pointer"
                    checked={formData.enableSolana}
                    onChange={(e) => handleChange('enableSolana', e.target.checked)}
                  />
                </div>
                <p className="text-xs text-gray-500 leading-snug">
                  Allows the agent to initiate SOL transfers. Requires user to approve transactions.
                </p>
                
                {formData.enableSolana && (
                    <div className="mt-4 pt-3 border-t border-gray-800 animate-in fade-in slide-in-from-top-1">
                        <label className="block text-xs font-medium text-gray-400 mb-1.5 flex items-center gap-1">
                            <Wallet size={12} /> Default Recipient (Optional)
                        </label>
                        <input 
                            type="text" 
                            className="w-full bg-gray-900 border border-gray-700 rounded px-2 py-1.5 text-xs text-white font-mono focus:ring-1 focus:ring-primary-500"
                            placeholder="Public Key (e.g. 7F9...)"
                            value={formData.solanaReceiver || ''}
                            onChange={(e) => handleChange('solanaReceiver', e.target.value)}
                        />
                        <p className="text-[10px] text-gray-600 mt-1">
                            The agent will use this address if the user asks to "send money to you".
                        </p>
                    </div>
                )}
              </div>

              {/* Temperature */}
              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-sm font-medium text-gray-400">Temperature</label>
                  <span className="text-sm font-mono text-primary-400">{formData.temperature}</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="2" 
                  step="0.1"
                  className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary-500"
                  value={formData.temperature}
                  onChange={(e) => handleChange('temperature', parseFloat(e.target.value))}
                />
                <p className="text-xs text-gray-500 mt-1">Higher values mean more creative/random responses.</p>
              </div>

              {/* Top K */}
              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-sm font-medium text-gray-400">Top K</label>
                  <span className="text-sm font-mono text-primary-400">{formData.topK}</span>
                </div>
                <input 
                  type="range" 
                  min="1" 
                  max="40" 
                  step="1"
                  className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary-500"
                  value={formData.topK}
                  onChange={(e) => handleChange('topK', parseInt(e.target.value))}
                />
              </div>

              {/* Top P */}
              <div>
                <div className="flex justify-between mb-2">
                  <label className="text-sm font-medium text-gray-400">Top P</label>
                  <span className="text-sm font-mono text-primary-400">{formData.topP}</span>
                </div>
                <input 
                  type="range" 
                  min="0" 
                  max="1" 
                  step="0.05"
                  className="w-full h-2 bg-gray-700 rounded-lg appearance-none cursor-pointer accent-primary-500"
                  value={formData.topP}
                  onChange={(e) => handleChange('topP', parseFloat(e.target.value))}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
