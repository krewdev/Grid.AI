"""
GRid AI - End-to-End System Integration
Complete workflow demonstrating all layers working together

Flow:
1. PLC Middleware reads device state
2. AI Engine generates forecast and trading signals
3. Hedera Smart Contracts execute trades
4. PLC Middleware dispatches devices based on trades
"""

import asyncio
import time
import sys
import os
from typing import Dict, List
from datetime import datetime

# Ensure we can import from the examples directory
current_dir = os.path.dirname(os.path.abspath(__file__))
# Go up two levels to reach the examples root
examples_dir = os.path.abspath(os.path.join(current_dir, '..'))
if examples_dir not in sys.path:
    sys.path.insert(0, examples_dir)

from plc_middleware.hardware_abstraction import HardwareManager, ModbusInterface
from ai_engine.demand_forecast import LSTMDemandForecaster
from ai_engine.optimization_agent import OptimizationAgent
from ai_engine.trading_signal_generator import TradingSignalGenerator, MarketConditions
from integration.hedera_service import HederaService

class GRidAISystem:
    """
    Complete GRid AI system integration
    
    Coordinates:
    - Hardware layer (PLC middleware)
    - AI layer (forecasting + optimization)
    - Blockchain layer (Hedera smart contracts)
    """

    def __init__(
        self,
        hardware_manager: HardwareManager,
        forecaster: LSTMDemandForecaster,
        optimizer: OptimizationAgent,
        signal_generator: TradingSignalGenerator,
        energy_token=None,
        marketplace=None
    ):
        self.hardware = hardware_manager
        self.forecaster = forecaster
        self.optimizer = optimizer
        self.signal_generator = signal_generator
        self.hedera_service = HederaService()
        
        self.historical_demand = []
        self.running = False

    async def run_optimization_cycle(self) -> Dict:
        """
        Execute one complete optimization cycle:
        1. Read device states
        2. Generate forecast
        3. Generate trading signals
        4. Execute trades on Hedera
        5. Dispatch devices
        """
        print("\n=== GRid AI Optimization Cycle ===")
        
        # Step 1: Read device states from PLCs
        print("\n1. Reading device states...")
        device_states = self.hardware.get_all_device_states()
        
        for device_id, state in device_states.items():
            print(f"   {device_id}: {state.power_output_kw:.2f} kW, "
                  f"Battery: {state.battery_soc_percent:.1f}%")
            self.historical_demand.append(state.load_demand_kw)
        
        # Step 2: Generate demand forecast
        print("\n2. Generating demand forecast...")
        if len(self.historical_demand) >= 168:  # Need at least 1 week of data
            forecast = self.forecaster.predict(
                self.historical_demand[-168:],  # Last week
                weather_data=None
            )
            avg_forecast = sum(f.predicted_demand_kw for f in forecast) / len(forecast)
            print(f"   Average 24h forecast: {avg_forecast:.2f} kW")
        else:
            forecast = []
            avg_forecast = sum(s.load_demand_kw for s in device_states.values()) / max(1, len(device_states)) if device_states else 5.0
            print(f"   Using current demand (insufficient history): {avg_forecast:.2f} kW")
        
        # Step 3: Get market conditions
        print("\n3. Fetching market conditions...")
        market = MarketConditions(
            current_price=0.12,  # $0.12/kWh (would fetch from oracle in production)
            price_trend="stable",
            volatility=0.02,
            volume_24h=1000.0,
            timestamp=time.time()
        )
        print(f"   Current price: ${market.current_price:.4f}/kWh")
        
        # Step 4: Generate trading signals
        print("\n4. Generating trading signals...")
        
        # Handle empty states for simulation
        battery_soc = 50.0
        solar_gen = 0.0
        if device_states:
            battery_soc = sum(s.battery_soc_percent for s in device_states.values()) / len(device_states)
            solar_gen = sum(s.power_output_kw for s in device_states.values())

        current_state = {
            'demand': avg_forecast,
            'battery_soc': battery_soc,
            'solar_generation': solar_gen,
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
        
        # Step 5: Execute trades on Hedera
        trades_executed = []
        if opportunities:
            print("\n5. Executing trades on Hedera...")
            for opp in opportunities[:3]:  # Limit to top 3 opportunities
                signal = opp.signal
                print(f"   {signal.action.upper()} {signal.amount_kwh} kWh at ${signal.price_per_kwh:.4f}/kWh")
                
                # Execute trade via Hedera Service
                try:
                    if signal.action in ["buy", "sell"]:
                        # Mock IDs for autonomous trading
                        buyer_id = "0.0.12345" if signal.action == "buy" else "0.0.67890"
                        seller_id = "0.0.67890" if signal.action == "buy" else "0.0.12345"
                        
                        tx_id = self.hedera_service.execute_trade(
                            buyer_id, 
                            seller_id, 
                            int(signal.amount_kwh), 
                            signal.price_per_kwh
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
        
        # Step 6: Dispatch devices based on optimization
        print("\n6. Optimizing device dispatch...")
        devices_list = [
            {
                'device_id': device_id,
                'battery_soc_percent': state.battery_soc_percent,
                'power_output_kw': state.power_output_kw
            }
            for device_id, state in device_states.items()
        ]
        
        dispatch_decisions = self.optimizer.optimize_dispatch(
            devices_list,
            {'predicted_demand': avg_forecast},
            market.current_price
        )
        
        for decision in dispatch_decisions:
            print(f"   {decision.device_id}: Setpoint {decision.power_setpoint_kw:.2f} kW")
            
            # Execute dispatch command
            try:
                self.hardware.write_power_setpoint(decision.device_id, decision.power_setpoint_kw)
                print(f"      ✓ Dispatch command sent")
            except Exception as e:
                print(f"      ✗ Dispatch failed: {e}")
        
        # Summary
        print("\n=== Cycle Complete ===")
        total_profit = sum(t['profit'] for t in trades_executed)
        total_savings = sum(d.expected_cost_savings for d in dispatch_decisions)
        
        return {
            'timestamp': datetime.now().isoformat(),
            'trades_executed': len(trades_executed),
            'total_profit': total_profit,
            'total_savings': total_savings,
            'devices_optimized': len(dispatch_decisions)
        }

    async def run_continuous(self, interval_seconds: int = 300):
        self.running = True
        print(f"Starting GRid AI system (cycle interval: {interval_seconds}s)")
        
        while self.running:
            try:
                result = await self.run_optimization_cycle()
                print(f"\nWaiting {interval_seconds}s until next cycle...")
                await asyncio.sleep(interval_seconds)
            except KeyboardInterrupt:
                print("\nStopping GRid AI system...")
                self.running = False
            except Exception as e:
                print(f"\nError in optimization cycle: {e}")
                await asyncio.sleep(60)

    def stop(self):
        self.running = False

if __name__ == "__main__":
    # Example usage
    async def main():
        print("Initializing GRid AI System...")
        hardware = HardwareManager()
        # hardware.add_device(...) 
        
        forecaster = LSTMDemandForecaster(input_size=10, hidden_size=64)
        optimizer = OptimizationAgent(state_size=12, action_size=10)
        signal_generator = TradingSignalGenerator(forecaster, optimizer)
        
        system = GRidAISystem(
            hardware,
            forecaster,
            optimizer,
            signal_generator
        )
        
        await system.run_optimization_cycle()

    asyncio.run(main())
