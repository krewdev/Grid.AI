import React, { useState, useEffect } from 'react';
import { Layout } from './components/Layout';
import { EnergyDashboard } from './components/EnergyDashboard';
import { solanaService } from './services/solanaService';

function App() {
  const [activeTab, setActiveTab] = useState<'dashboard' | 'smart-panel' | 'settings'>('dashboard');
  const [walletKey, setWalletKey] = useState<string | null>(null);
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

  // Wallet listeners
  useEffect(() => {
    const unsubConnect = solanaService.on('connect', (key: string) => setWalletKey(key));
    const unsubDisconnect = solanaService.on('disconnect', () => setWalletKey(null));

    return () => {
      unsubConnect();
      unsubDisconnect();
    };
  }, []);

  const renderContent = () => {
    switch (activeTab) {
      case 'dashboard':
        return <EnergyDashboard />;
      case 'smart-panel':
        return <div className="p-10 text-white">Smart Panel Configuration (Coming Soon)</div>;
      case 'settings':
        return <div className="p-10 text-white">System Settings (Coming Soon)</div>;
      default:
        return <EnergyDashboard />;
    }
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
    <Layout activeTab={activeTab} onNavigate={(tab) => setActiveTab(tab as any)} walletKey={walletKey}>
      {renderContent()}
    </Layout>
  );
}

export default App;
