"""
GRid AI - End-to-End System Integration
Complete workflow demonstrating all layers working together
"""

import asyncio
import time
import sys
import os
from typing import Dict
from datetime import datetime

# Add project root to sys.path so we can import examples as a package
project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from examples.plc_middleware.hardware_abstraction import HardwareManager, ModbusInterface
from examples.ai_engine.demand_forecast import LSTMDemandForecaster
from examples.ai_engine.optimization_agent import OptimizationAgent
from examples.ai_engine.trading_signal_generator import TradingSignalGenerator, MarketConditions
from examples.integration.hedera_service import HederaService


class GRidAISystem:
    """
    Complete GRid AI system integration
    """

    def __init__(
        self,
        hardware_manager: HardwareManager,
        forecaster: LSTMDemandForecaster,
        optimizer: OptimizationAgent,
        signal_generator: TradingSignalGenerator,
    ):
        self.hardware = hardware_manager
        self.forecaster = forecaster
        self.optimizer = optimizer
        self.signal_generator = signal_generator
        self.hedera_service = HederaService()
        
        self.historical_demand = []
        self.running = False

    async def run_optimization_cycle(self) -> Dict:
        print("\n=== GRid AI Optimization Cycle ===")
        
        print("\n1. Reading device states...")
        device_states = self.hardware.get_all_device_states()
        
        for device_id, state in device_states.items():
            print(f"   {device_id}: {state.power_output_kw:.2f} kW")
            self.historical_demand.append(state.load_demand_kw)
        
        print("\n2. Generating demand forecast...")
        avg_forecast = 5.0
        if device_states:
            avg_forecast = sum(s.load_demand_kw for s in device_states.values()) / len(device_states)
        print(f"   Using current demand: {avg_forecast:.2f} kW")
        
        print("\n3. Fetching market conditions...")
        market = MarketConditions(
            current_price=0.12,
            price_trend="stable",
            volatility=0.02,
            volume_24h=1000.0,
            timestamp=time.time()
        )
        print(f"   Current price: ${market.current_price:.4f}/kWh")
        
        print("\n4. Generating trading signals...")
        current_state = {
            'demand': avg_forecast,
            'battery_soc': 50.0,
            'solar_generation': 0.0,
            'grid_price': market.current_price,
            'timestamp': time.time()
        }
        
        opportunities = self.signal_generator.generate_opportunities(
            current_state,
            market,
            self.historical_demand[-720:] if len(self.historical_demand) >= 720 else self.historical_demand,
            weather_data=None
        )
        
        print(f"   Found {len(opportunities)} trading opportunities")
        
        trades_executed = []
        if opportunities:
            print("\n5. Executing trades on Hedera...")
            for opp in opportunities[:3]:
                signal = opp.signal
                print(f"   {signal.action.upper()} {signal.amount_kwh} kWh at ${signal.price_per_kwh:.4f}/kWh")
                
                try:
                    if signal.action in ["buy", "sell"]:
                        buyer_id = "0.0.12345" if signal.action == "buy" else "0.0.67890"
                        seller_id = "0.0.67890" if signal.action == "buy" else "0.0.12345"
                        
                        tx_id = self.hedera_service.execute_trade(
                            buyer_id, seller_id, int(signal.amount_kwh), signal.price_per_kwh
                        )
                        
                        trades_executed.append({
                            'action': signal.action,
                            'amount': signal.amount_kwh,
                            'price': signal.price_per_kwh,
                            'profit': opp.expected_profit,
                            'tx_id': tx_id
                        })
                        print(f"   ✓ Trade executed: {tx_id}")
                except Exception as e:
                    print(f"   ✗ Trade failed: {e}")
        
        print("\n=== Cycle Complete ===")
        total_profit = sum(t['profit'] for t in trades_executed)
        
        return {
            'timestamp': datetime.now().isoformat(),
            'trades_executed': len(trades_executed),
            'total_profit': total_profit,
        }

    async def run_continuous(self, interval_seconds: int = 300):
        self.running = True
        print(f"Starting GRid AI system (cycle interval: {interval_seconds}s)")
        
        while self.running:
            try:
                await self.run_optimization_cycle()
                await asyncio.sleep(interval_seconds)
            except KeyboardInterrupt:
                self.running = False
            except Exception as e:
                print(f"\nError: {e}")
                await asyncio.sleep(60)

    def stop(self):
        self.running = False


if __name__ == "__main__":
    async def main():
        print("Initializing GRid AI System...")
        hardware = HardwareManager()
        forecaster = LSTMDemandForecaster(input_size=10, hidden_size=64)
        optimizer = OptimizationAgent(state_size=12, action_size=10)
        signal_generator = TradingSignalGenerator(forecaster, optimizer)
        
        system = GRidAISystem(hardware, forecaster, optimizer, signal_generator)
        await system.run_optimization_cycle()

    asyncio.run(main())
