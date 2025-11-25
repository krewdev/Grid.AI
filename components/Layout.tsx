import React from 'react';
import { LayoutGrid, Settings, Zap, Terminal, Wallet } from 'lucide-react';
import { solanaService } from '../services/solanaService';
import { Button } from './ui/Button';

interface LayoutProps {
  children: React.ReactNode;
  activeTab: 'dashboard' | 'smart-panel' | 'settings';
  onNavigate: (tab: 'dashboard' | 'smart-panel' | 'settings') => void;
  walletKey: string | null;
}

export const Layout: React.FC<LayoutProps> = ({ children, activeTab, onNavigate, walletKey }) => {
  
  const handleConnect = async () => {
    try {
      await solanaService.connect();
    } catch (e) {
      console.error(e);
    }
  };

  const handleDisconnect = async () => {
    await solanaService.disconnect();
  };

  return (
    <div className="flex h-screen w-full overflow-hidden bg-gray-950 text-gray-100">
      {/* Sidebar */}
      <aside className="w-20 lg:w-64 flex-shrink-0 border-r border-gray-800 bg-gray-900/50 backdrop-blur-xl flex flex-col justify-between">
        <div>
          <div className="h-16 flex items-center justify-center lg:justify-start lg:px-6 border-b border-gray-800">
            <div className="h-8 w-8 rounded-lg bg-green-600 flex items-center justify-center text-white font-bold shadow-lg shadow-green-500/30">
              G
            </div>
            <span className="ml-3 font-bold text-lg tracking-tight hidden lg:block">GRid AI</span>
          </div>

          <nav className="p-4 space-y-2">
            <button
              onClick={() => onNavigate('dashboard')}
              className={`w-full flex items-center p-3 rounded-xl transition-all ${
                activeTab === 'dashboard' 
                ? 'bg-green-600/10 text-green-400 ring-1 ring-green-600/20' 
                : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
              }`}
            >
              <LayoutGrid size={20} />
              <span className="ml-3 font-medium hidden lg:block">Dashboard</span>
            </button>

            <button
              onClick={() => onNavigate('smart-panel')}
              className={`w-full flex items-center p-3 rounded-xl transition-all ${
                activeTab === 'smart-panel' 
                ? 'bg-green-600/10 text-green-400 ring-1 ring-green-600/20' 
                : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
              }`}
            >
              <Zap size={20} />
              <span className="ml-3 font-medium hidden lg:block">Smart Panel</span>
            </button>

            <button
              onClick={() => onNavigate('settings')}
              className={`w-full flex items-center p-3 rounded-xl transition-all ${
                activeTab === 'settings' 
                ? 'bg-green-600/10 text-green-400 ring-1 ring-green-600/20' 
                : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
              }`}
            >
              <Settings size={20} />
              <span className="ml-3 font-medium hidden lg:block">Settings</span>
            </button>
          </nav>
        </div>

        <div className="p-4 space-y-4 border-t border-gray-800">
          <div className="p-4 rounded-xl bg-gray-800/50 border border-gray-700/50">
             <div className="flex items-center gap-3 text-gray-400 mb-2">
               <Terminal size={16} />
               <span className="text-xs font-mono uppercase tracking-wider hidden lg:block">Network</span>
             </div>
             <div className="flex items-center gap-2">
               <span className="h-2 w-2 rounded-full bg-green-500 animate-pulse"></span>
               <span className="text-xs text-gray-300 font-medium hidden lg:block">Hedera Testnet</span>
             </div>
          </div>

          {walletKey ? (
            <div className="p-3 rounded-xl bg-green-900/20 border border-green-500/30">
               <div className="flex items-center justify-between mb-2">
                  <span className="text-xs text-green-300 font-bold uppercase">Wallet Connected</span>
                  <button onClick={handleDisconnect} className="text-xs text-gray-400 hover:text-white">
                    <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"></path><line x1="12" y1="2" x2="12" y2="12"></line></svg>
                  </button>
               </div>
               <div className="text-xs font-mono text-gray-300 truncate" title={walletKey}>
                 {walletKey.slice(0, 4)}...{walletKey.slice(-4)}
               </div>
            </div>
          ) : (
             <Button 
              variant="secondary" 
              size="sm" 
              className="w-full" 
              onClick={handleConnect}
              icon={<Wallet size={14}/>}
            >
               <span className="hidden lg:inline">Connect Wallet</span>
               <span className="lg:hidden">Wallet</span>
            </Button>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
         {/* Decorative Background Elements */}
        <div className="absolute top-0 left-0 w-full h-96 bg-gradient-to-b from-green-900/10 to-transparent pointer-events-none" />
        <div className="relative flex-1 overflow-auto">
          {children}
        </div>
      </main>
    </div>
  );
};
