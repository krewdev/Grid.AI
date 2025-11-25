import React, { useState, useEffect } from 'react';
import { Activity, Battery, Sun, Zap, DollarSign, TrendingUp, Server } from 'lucide-react';
import { Button } from './ui/Button';

interface SystemStatus {
  power: {
    total_generation_kw: number;
    total_demand_kw: number;
    net_kw: number;
  };
  battery: {
    average_soc_percent: number;
  };
  status: string;
}

export const EnergyDashboard: React.FC = () => {
  const [status, setStatus] = useState<SystemStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStatus = async () => {
      try {
        // In production, this would fetch from the Python API
        // const res = await fetch('http://localhost:5000/api/system/status');
        // const data = await res.json();
        
        // Mock data for POC
        const generation = 5.2 + Math.random();
        const demand = 3.8 + Math.random() * 0.5;
        const mockData: SystemStatus = {
          power: {
            total_generation_kw: generation,
            total_demand_kw: demand,
            net_kw: generation - demand
          },
          battery: {
            average_soc_percent: 76
          },
          status: 'operational'
        };
        
        setStatus(mockData);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    };

    fetchStatus();
    const interval = setInterval(fetchStatus, 2000);
    return () => clearInterval(interval);
  }, []);

  if (loading) return <div className="p-10 text-white">Loading system status...</div>;

  return (
    <div className="p-6 lg:p-10 space-y-8">
      <div className="flex justify-between items-center">
        <div>
          <h1 className="text-3xl font-bold text-white">Energy Monitor</h1>
          <p className="text-gray-400">Real-time grid optimization status</p>
        </div>
        <div className="flex gap-3">
            <span className="px-3 py-1 bg-green-900/30 text-green-400 rounded-full text-sm border border-green-800 flex items-center gap-2">
                <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                System Operational
            </span>
        </div>
      </div>

      {/* Key Metrics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Solar Generation */}
        <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-xl backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-yellow-500/10 rounded-lg text-yellow-500">
                    <Sun size={24} />
                </div>
                <span className="text-xs text-gray-500">Generation</span>
            </div>
            <div className="text-2xl font-bold text-white mb-1">
                {status?.power.total_generation_kw.toFixed(2)} kW
            </div>
            <div className="text-sm text-green-400 flex items-center gap-1">
                <TrendingUp size={12} /> +12% vs avg
            </div>
        </div>

        {/* Consumption */}
        <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-xl backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-blue-500/10 rounded-lg text-blue-500">
                    <Zap size={24} />
                </div>
                <span className="text-xs text-gray-500">Demand</span>
            </div>
            <div className="text-2xl font-bold text-white mb-1">
                {status?.power.total_demand_kw.toFixed(2)} kW
            </div>
            <div className="text-sm text-gray-400">
                Normal load
            </div>
        </div>

        {/* Battery Status */}
        <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-xl backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-green-500/10 rounded-lg text-green-500">
                    <Battery size={24} />
                </div>
                <span className="text-xs text-gray-500">Battery SOC</span>
            </div>
            <div className="text-2xl font-bold text-white mb-1">
                {status?.battery.average_soc_percent.toFixed(1)}%
            </div>
            <div className="w-full bg-gray-800 h-1.5 rounded-full mt-2">
                <div 
                    className="bg-green-500 h-1.5 rounded-full transition-all duration-500" 
                    style={{width: `${status?.battery.average_soc_percent}%`}}
                ></div>
            </div>
        </div>

        {/* Savings/Revenue */}
        <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-xl backdrop-blur-sm">
            <div className="flex items-center justify-between mb-4">
                <div className="p-3 bg-purple-500/10 rounded-lg text-purple-500">
                    <DollarSign size={24} />
                </div>
                <span className="text-xs text-gray-500">Est. Savings</span>
            </div>
            <div className="text-2xl font-bold text-white mb-1">
                $12.50
            </div>
            <div className="text-sm text-gray-400">
                Today
            </div>
        </div>
      </div>

      {/* Main Chart Area (Placeholder) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-gray-900/50 border border-gray-800 p-6 rounded-xl">
              <h3 className="text-lg font-semibold text-white mb-6">Energy Balance (24h)</h3>
              <div className="h-64 flex items-end justify-between gap-2">
                  {/* Simple CSS Bar Chart */}
                  {[...Array(24)].map((_, i) => {
                      const height = 20 + Math.random() * 60;
                      return (
                          <div key={i} className="w-full bg-gray-800 rounded-t-sm relative group h-full flex items-end">
                              <div 
                                className="w-full bg-primary-600/50 group-hover:bg-primary-500 transition-all" 
                                style={{height: `${height}%`}}
                              ></div>
                          </div>
                      )
                  })}
              </div>
              <div className="flex justify-between text-xs text-gray-500 mt-4">
                  <span>00:00</span>
                  <span>06:00</span>
                  <span>12:00</span>
                  <span>18:00</span>
                  <span>23:59</span>
              </div>
          </div>

          {/* Active AI Signals */}
          <div className="bg-gray-900/50 border border-gray-800 p-6 rounded-xl">
              <h3 className="text-lg font-semibold text-white mb-4 flex items-center gap-2">
                  <Activity size={18} className="text-primary-400"/> AI Decisions
              </h3>
              <div className="space-y-4">
                  <div className="p-3 bg-gray-800/50 rounded-lg border-l-2 border-green-500">
                      <div className="flex justify-between text-sm mb-1">
                          <span className="text-white font-medium">Charge Battery</span>
                          <span className="text-xs text-gray-500">2m ago</span>
                      </div>
                      <p className="text-xs text-gray-400">Excess solar generation detected. Storing for evening peak.</p>
                  </div>
                  
                  <div className="p-3 bg-gray-800/50 rounded-lg border-l-2 border-blue-500">
                      <div className="flex justify-between text-sm mb-1">
                          <span className="text-white font-medium">Broadcast Sell Order</span>
                          <span className="text-xs text-gray-500">15m ago</span>
                      </div>
                      <p className="text-xs text-gray-400">Listing 10kWh @ $0.15/kWh on Hedera Network.</p>
                  </div>
                  
                  <div className="p-3 bg-gray-800/50 rounded-lg border-l-2 border-gray-600 opacity-70">
                      <div className="flex justify-between text-sm mb-1">
                          <span className="text-gray-300 font-medium">Forecast Updated</span>
                          <span className="text-xs text-gray-500">1h ago</span>
                      </div>
                      <p className="text-xs text-gray-400">Demand predicted to rise by 15% at 18:00.</p>
                  </div>
              </div>
          </div>
      </div>
    </div>
  );
};

