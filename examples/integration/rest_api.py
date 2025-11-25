"""
GRid AI - REST API
HTTP interface for GRid AI system
"""

from flask import Flask, jsonify, request
from flask_cors import CORS
import logging
import time
import sys
import os

# Add project root to sys.path so we can import examples as a package
project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
if project_root not in sys.path:
    sys.path.insert(0, project_root)

from examples.plc_middleware.hardware_abstraction import HardwareManager
from examples.ai_engine.demand_forecast import LSTMDemandForecaster
from examples.ai_engine.optimization_agent import OptimizationAgent
from examples.ai_engine.trading_signal_generator import TradingSignalGenerator, MarketConditions
from examples.integration.hedera_service import HederaService

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Initialize Components
logger.info("Initializing GRid AI System Components...")

# 1. Hardware
hardware = HardwareManager()

# 2. AI
forecaster = LSTMDemandForecaster(input_size=10, hidden_size=64)
optimizer = OptimizationAgent(state_size=12, action_size=10)
signal_generator = TradingSignalGenerator(forecaster, optimizer)

# 3. Hedera
hedera_service = HederaService()

# Mock historical data for POC
historical_demand = [5.0 + (i % 24)/10.0 for i in range(200)]

@app.route('/api/health', methods=['GET'])
def health_check():
    return jsonify({
        'status': 'healthy',
        'service': 'GRid AI API',
        'version': '1.0.0',
        'hedera_connected': True
    })

@app.route('/api/devices', methods=['GET'])
def list_devices():
    try:
        device_states = hardware.get_all_device_states()
        devices = []
        for device_id, state in device_states.items():
            devices.append({
                'device_id': device_id,
                'protocol': state.protocol,
                'power_output_kw': state.power_output_kw,
                'status': state.status
            })
        return jsonify({'devices': devices, 'count': len(devices)})
    except Exception as e:
        logger.error(f"Error listing devices: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/trading/execute', methods=['POST'])
def execute_trade():
    """Execute a trade on Hedera"""
    try:
        data = request.get_json()
        action = data.get('action')  # "buy" or "sell"
        amount_kwh = float(data.get('amount_kwh', 0.0))
        price_per_kwh = float(data.get('price_per_kwh', 0.0))
        
        if action == "buy":
            buyer_id = "0.0.12345"
            seller_id = "0.0.67890"
        else:
            buyer_id = "0.0.67890"
            seller_id = "0.0.12345"
            
        tx_id = hedera_service.execute_trade(buyer_id, seller_id, amount_kwh, price_per_kwh)
        
        return jsonify({
            'success': True,
            'transaction_id': tx_id,
            'action': action,
            'amount_kwh': amount_kwh,
            'total_cost': amount_kwh * price_per_kwh,
            'network': 'Hedera Testnet',
            'message': 'Trade settled on-chain'
        })
    except Exception as e:
        logger.error(f"Error executing trade: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/trading/signals', methods=['GET'])
def get_trading_signals():
    """Get AI-generated trading signals"""
    try:
        market = MarketConditions(
            current_price=0.12,
            price_trend="stable",
            volatility=0.02,
            volume_24h=1000.0,
            timestamp=time.time()
        )
        
        current_state = {
            'demand': 5.0,
            'battery_soc': 50.0,
            'solar_generation': 3.0,
            'grid_price': market.current_price,
            'timestamp': time.time()
        }
        
        opportunities = signal_generator.generate_opportunities(
            current_state,
            market,
            historical_demand,
            weather_data=None
        )
        
        signals = []
        for opp in opportunities[:5]:
            signals.append({
                'action': opp.signal.action,
                'amount_kwh': opp.signal.amount_kwh,
                'price_per_kwh': opp.signal.price_per_kwh,
                'expected_profit': opp.expected_profit,
                'risk_level': opp.risk_level,
                'confidence': opp.signal.confidence
            })
        
        return jsonify({'signals': signals, 'count': len(signals)})
    except Exception as e:
        logger.error(f"Error generating signals: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/system/status', methods=['GET'])
def get_system_status():
    """Get overall system status (Mocked for POC if no devices)"""
    try:
        device_states = hardware.get_all_device_states()
        
        # Mock data if empty (for frontend dev)
        if not device_states:
            return jsonify({
                'status': 'operational',
                'devices': {'total': 5, 'online': 5, 'offline': 0},
                'power': {
                    'total_generation_kw': 5.2,
                    'total_demand_kw': 3.8,
                    'net_kw': 1.4
                },
                'battery': {'average_soc_percent': 76.5},
                'historical_data_points': len(historical_demand)
            })
            
        total_power = sum(s.power_output_kw for s in device_states.values())
        total_demand = sum(s.load_demand_kw for s in device_states.values())
        
        return jsonify({
            'status': 'operational',
            'devices': {'total': len(device_states)},
            'power': {
                'total_generation_kw': total_power,
                'total_demand_kw': total_demand,
                'net_kw': total_power - total_demand
            }
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
