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

# Ensure we can import from the examples directory
current_dir = os.path.dirname(os.path.abspath(__file__))
# Go up two levels to reach the examples root
examples_dir = os.path.abspath(os.path.join(current_dir, '..'))
if examples_dir not in sys.path:
    sys.path.insert(0, examples_dir)

from integration.end_to_end_workflow import GRidAISystem
from integration.hedera_service import HederaService
from plc_middleware.hardware_abstraction import HardwareManager
from ai_engine.demand_forecast import LSTMDemandForecaster
from ai_engine.optimization_agent import OptimizationAgent
from ai_engine.trading_signal_generator import TradingSignalGenerator, MarketConditions

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)

# Initialize Components
logger.info("Initializing GRid AI System Components...")

# 1. Hardware
hardware = HardwareManager()
# For POC, we might want to attach the simulator or mock devices
# hardware.add_device("solar_001", ...) 

# 2. AI
forecaster = LSTMDemandForecaster(input_size=10, hidden_size=64)
optimizer = OptimizationAgent(state_size=12, action_size=10)
signal_generator = TradingSignalGenerator(forecaster, optimizer)

# 3. Hedera
hedera_service = HederaService()

# 4. System Integration
# We pass None for energy_token/marketplace for now as we use HederaService directly in API
# or we could wrap HederaService in a compatible interface
system = GRidAISystem(
    hardware,
    forecaster,
    optimizer,
    signal_generator,
    energy_token=None,
    marketplace=None
)

# Initialize mock historical data for POC
system.historical_demand = [5.0 + (i % 24)/10.0 for i in range(200)]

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
        device_states = system.hardware.get_all_device_states()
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
        
        # Determine buyer/seller based on action
        # In a real app, this would come from the user session or matched order
        if action == "buy":
            buyer_id = "0.0.12345" # User
            seller_id = "0.0.67890" # Grid/Peer
        else:
            buyer_id = "0.0.67890" # Grid/Peer
            seller_id = "0.0.12345" # User
            
        # Execute on Hedera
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

@app.route('/api/system/status', methods=['GET'])
def get_system_status():
    """Get overall system status (Mocked for POC if no devices)"""
    try:
        device_states = system.hardware.get_all_device_states()
        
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
                'historical_data_points': len(system.historical_demand)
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
