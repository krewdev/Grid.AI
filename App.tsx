import React, { useState, useEffect, useRef } from 'react';
import { Layout } from './components/Layout';
import { AgentBuilder } from './components/AgentBuilder';
import { ChatInterface } from './components/ChatInterface';
import { AgentConfig, AgentPackage } from './types';
import { DEFAULT_AGENT, STORAGE_KEYS, WORLD_CLASS_TRADING_AGENT } from './constants';
import { Plus, Bot, Edit2, Trash2, ExternalLink, Download, Upload, FileUp, GitBranch } from 'lucide-react';
import { Button } from './components/ui/Button';
import { solanaService } from './services/solanaService';

function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'builder' | 'playground'>('dashboard');
  const [agents, setAgents] = useState<AgentConfig[]>([]);
  const [editingAgent, setEditingAgent] = useState<AgentConfig | undefined>(undefined);
  const [activeAgent, setActiveAgent] = useState<AgentConfig | null>(null);
  const [walletKey, setWalletKey] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [error, setError] = useState<Error | null>(null);

  // Error boundary
  useEffect(() => {
    const handleError = (event: ErrorEvent) => {
      console.error('App error:', event.error);
      setError(event.error);
    };
    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  // Load agents from storage on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEYS.AGENTS);
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // Ensure compatibility for older agents without version
        const migrated = parsed.map((a: any) => ({
             ...a,
             version: a.version || 1
        }));
        setAgents(migrated);
      } catch (e) {
        console.error("Failed to load agents", e);
      }
    } else {
      // Auto-create the world-class trading agent on first load
      const tradingAgent: AgentConfig = {
        ...WORLD_CLASS_TRADING_AGENT,
        id: crypto.randomUUID(),
        createdAt: Date.now(),
        updatedAt: Date.now()
      };
      setAgents([tradingAgent]);
      localStorage.setItem(STORAGE_KEYS.AGENTS, JSON.stringify([tradingAgent]));
    }

    // Wallet listeners
    const unsubConnect = solanaService.on('connect', (key: string) => setWalletKey(key));
    const unsubDisconnect = solanaService.on('disconnect', () => setWalletKey(null));

    return () => {
      unsubConnect();
      unsubDisconnect();
    };
  }, []);

  // Save agents when updated
  const persistAgents = (newAgents: AgentConfig[]) => {
    setAgents(newAgents);
    localStorage.setItem(STORAGE_KEYS.AGENTS, JSON.stringify(newAgents));
  };

  const handleSaveAgent = (agent: AgentConfig) => {
    const exists = agents.find(a => a.id === agent.id);
    if (exists) {
      persistAgents(agents.map(a => a.id === agent.id ? agent : a));
    } else {
      persistAgents([...agents, agent]);
    }
    setEditingAgent(undefined);
    setActiveTab('dashboard');
  };

  const handleDeleteAgent = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (confirm('Are you sure you want to delete this agent?')) {
      persistAgents(agents.filter(a => a.id !== id));
    }
  };

  const handleEditAgent = (agent: AgentConfig, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingAgent(agent);
    setActiveTab('builder');
  };

  const handleCreateNew = () => {
    setEditingAgent(undefined);
    setActiveTab('builder');
  };

  // Export Agent as a downloadable package
  const handleExportAgent = (agent: AgentConfig, e: React.MouseEvent) => {
    e.stopPropagation();
    
    const packageData: AgentPackage = {
        schemaVersion: "1.0.0",
        exportedAt: new Date().toISOString(),
        agent: agent,
        dependencies: agent.enableSolana ? ['@solana/web3.js'] : []
    };

    const dataStr = JSON.stringify(packageData, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement('a');
    // Filename: [name]-v[version].forge.json
    const filename = `${agent.name.toLowerCase().replace(/\s+/g, '-')}-v${agent.version || 1}.forge.json`;
    
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Trigger hidden file input
  const handleImportClick = () => {
      fileInputRef.current?.click();
  };

  // Handle File Import
  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (!file) return;

      const reader = new FileReader();
      reader.onload = (e) => {
          try {
              const content = e.target?.result as string;
              const packageData: AgentPackage = JSON.parse(content);
              
              // Basic validation
              if (!packageData.agent || !packageData.agent.id) {
                  throw new Error("Invalid agent package format");
              }

              const importedAgent = packageData.agent;
              const existingAgent = agents.find(a => a.id === importedAgent.id);

              if (existingAgent) {
                  // Version conflict / Update logic
                  if (importedAgent.version > (existingAgent.version || 1)) {
                      if (confirm(`Update existing agent "${existingAgent.name}" to version ${importedAgent.version}?`)) {
                          persistAgents(agents.map(a => a.id === importedAgent.id ? importedAgent : a));
                          alert('Agent updated successfully!');
                      }
                  } else {
                      const shouldOverwrite = confirm(`Agent "${importedAgent.name}" already exists with the same or newer version. Overwrite anyway?`);
                      if (shouldOverwrite) {
                          persistAgents(agents.map(a => a.id === importedAgent.id ? importedAgent : a));
                      } else {
                          // Create as copy
                          if(confirm("Create as a new copy instead?")) {
                              const copy = { ...importedAgent, id: crypto.randomUUID(), name: `${importedAgent.name} (Copy)` };
                              persistAgents([...agents, copy]);
                          }
                      }
                  }
              } else {
                  // New Import
                  persistAgents([...agents, importedAgent]);
                  alert(`Imported "${importedAgent.name}" successfully!`);
              }

          } catch (error) {
              console.error(error);
              alert("Failed to import agent. Invalid file format.");
          }
          // Reset input
          if (fileInputRef.current) fileInputRef.current.value = '';
      };
      reader.readAsText(file);
  };


  // Render content based on active tab
  const renderContent = () => {
    if (activeTab === 'builder') {
      return (
        <AgentBuilder 
          initialAgent={editingAgent} 
          onSave={handleSaveAgent}
          onTest={(tempAgent) => {
            setActiveAgent(tempAgent);
            setActiveTab('playground');
          }}
          onCancel={() => setActiveTab('dashboard')}
        />
      );
    }

    if (activeTab === 'playground') {
      if (!activeAgent && agents.length > 0) setActiveAgent(agents[0]);
      if (!activeAgent && agents.length === 0) {
        return (
           <div className="flex flex-col items-center justify-center h-full text-gray-400">
              <p className="mb-4">No agents available to test.</p>
              <Button onClick={handleCreateNew}>Create One</Button>
           </div>
        );
      }
      // If we have an active agent, show chat
      return (
        <div className="h-full flex">
          {/* Agent Selector Sidebar (Desktop) */}
          <div className="w-64 hidden lg:block bg-gray-900 border-r border-gray-800 p-4 overflow-y-auto">
            <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">Select Agent</h3>
            <div className="space-y-2">
              {agents.map(agent => (
                <button
                  key={agent.id}
                  onClick={() => setActiveAgent(agent)}
                  className={`w-full text-left p-3 rounded-lg text-sm transition-all ${
                    activeAgent?.id === agent.id 
                    ? 'bg-primary-600/20 text-primary-300 border border-primary-600/30' 
                    : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
                  }`}
                >
                  <div className="font-semibold">{agent.name}</div>
                  <div className="text-xs truncate opacity-70">{agent.model}</div>
                </button>
              ))}
              {agents.length === 0 && <p className="text-sm text-gray-600 italic">No agents created.</p>}
            </div>
          </div>
          <div className="flex-1 h-full">
            {activeAgent && <ChatInterface agent={activeAgent} walletKey={walletKey} />}
          </div>
        </div>
      );
    }

    // Dashboard
    return (
      <div className="p-6 lg:p-10">
        <input 
            type="file" 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            accept=".json" 
            className="hidden" 
        />
        
        <div className="flex items-center justify-between mb-8">
           <div>
             <h1 className="text-3xl font-bold text-white tracking-tight">Your Agents</h1>
             <p className="text-gray-400 mt-1">Manage, deploy, and share your specialized LLMs.</p>
           </div>
           <div className="flex gap-3">
               <Button variant="secondary" onClick={handleImportClick} icon={<Upload size={18} />}>Import</Button>
               <Button onClick={handleCreateNew} icon={<Plus size={18}/>}>Create Agent</Button>
           </div>
        </div>

        {agents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-20 bg-gray-900/30 border-2 border-dashed border-gray-800 rounded-2xl">
            <div className="h-16 w-16 bg-gray-800 rounded-full flex items-center justify-center mb-4">
              <Bot size={32} className="text-gray-600" />
            </div>
            <h3 className="text-xl font-semibold text-gray-300">No Agents Found</h3>
            <p className="text-gray-500 max-w-md text-center mt-2 mb-6">
              You haven't created any mini LLMs yet. Start by defining a persona and system instructions.
            </p>
            <div className="flex gap-3">
                <Button variant="secondary" onClick={handleImportClick} icon={<FileUp size={16}/>}>Import File</Button>
                <Button onClick={handleCreateNew}>Get Started</Button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {agents.map(agent => (
              <div 
                key={agent.id} 
                onClick={() => {
                  setActiveAgent(agent);
                  setActiveTab('playground');
                }}
                className="group bg-gray-900/50 border border-gray-800 hover:border-primary-500/50 rounded-xl p-6 cursor-pointer transition-all hover:shadow-xl hover:shadow-primary-900/10 flex flex-col justify-between h-64"
              >
                <div>
                  <div className="flex items-start justify-between mb-4">
                    <div className="h-10 w-10 rounded-lg bg-gradient-to-br from-gray-800 to-gray-900 border border-gray-700 flex items-center justify-center text-primary-400 shadow-inner">
                      <Bot size={20} />
                    </div>
                    <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                       <button 
                         onClick={(e) => handleExportAgent(agent, e)}
                         className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white"
                         title="Export Package"
                       >
                         <Download size={16} />
                       </button>
                       <button 
                         onClick={(e) => handleEditAgent(agent, e)}
                         className="p-2 hover:bg-gray-800 rounded-lg text-gray-400 hover:text-white"
                         title="Edit"
                       >
                         <Edit2 size={16} />
                       </button>
                       <button 
                         onClick={(e) => handleDeleteAgent(agent.id, e)}
                         className="p-2 hover:bg-red-900/30 rounded-lg text-gray-400 hover:text-red-400"
                         title="Delete"
                       >
                         <Trash2 size={16} />
                       </button>
                    </div>
                  </div>
                  <div className="flex justify-between items-start">
                    <h3 className="text-lg font-bold text-white mb-2 group-hover:text-primary-400 transition-colors">{agent.name}</h3>
                    <span className="text-[10px] bg-gray-800 px-2 py-0.5 rounded text-gray-400 border border-gray-700 flex items-center gap-1">
                        v{agent.version || 1}
                    </span>
                  </div>
                  <p className="text-sm text-gray-400 line-clamp-3 leading-relaxed">
                    {agent.description || "No description provided."}
                  </p>
                </div>
                
                <div className="mt-4 pt-4 border-t border-gray-800 flex items-center justify-between text-xs text-gray-500">
                  <div className="font-mono">{agent.model.split('-')[1] || 'flash'}</div>
                  <div className="flex items-center gap-1 text-primary-400 font-medium">
                    Launch <ExternalLink size={12} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen bg-gray-950 text-white p-8">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-bold text-red-400 mb-4">Error Loading App</h1>
          <pre className="bg-gray-900 p-4 rounded-lg overflow-auto text-sm">
            {error.message}
            {'\n\n'}
            {error.stack}
          </pre>
          <button 
            onClick={() => window.location.reload()} 
            className="mt-4 px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-500"
          >
            Reload Page
          </button>
        </div>
      </div>
    );
  }

  return (
    <Layout activeTab={activeTab} onNavigate={setActiveTab} walletKey={walletKey}>
      {renderContent()}
    </Layout>
  );
}

export default App;