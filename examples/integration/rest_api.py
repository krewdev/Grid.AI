"""
GRid AI - REST API
HTTP interface for GRid AI system

Endpoints:
- GET /api/devices - List all devices
- GET /api/devices/{id}/state - Get device state
- POST /api/devices/{id}/dispatch - Dispatch device
- GET /api/forecast - Get demand forecast
- GET /api/trading/signals - Get trading signals
- POST /api/trading/execute - Execute trade
- GET /api/system/status - Get system status
"""

from flask import Flask, jsonify, request
from flask_cors import CORS
from typing import Dict, List
import logging

from end_to_end_workflow import GRidAISystem

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = Flask(__name__)
CORS(app)  # Enable CORS for frontend

# Global system instance (would be initialized properly in production)
system: GRidAISystem = None


@app.route('/api/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        'status': 'healthy',
        'service': 'GRid AI API',
        'version': '1.0.0'
    })


@app.route('/api/devices', methods=['GET'])
def list_devices():
    """List all connected devices"""
    try:
        device_states = system.hardware.get_all_device_states()
        devices = []
        
        for device_id, state in device_states.items():
            devices.append({
                'device_id': device_id,
                'protocol': state.protocol,
                'power_output_kw': state.power_output_kw,
                'battery_soc_percent': state.battery_soc_percent,
                'load_demand_kw': state.load_demand_kw,
                'status': state.status,
                'timestamp': state.timestamp
            })
        
        return jsonify({
            'devices': devices,
            'count': len(devices)
        })
    except Exception as e:
        logger.error(f"Error listing devices: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/devices/<device_id>/state', methods=['GET'])
def get_device_state(device_id: str):
    """Get current state of a specific device"""
    try:
        state = system.hardware.read_device_state(device_id)
        
        if not state:
            return jsonify({'error': 'Device not found'}), 404
        
        return jsonify({
            'device_id': state.device_id,
            'protocol': state.protocol,
            'power_output_kw': state.power_output_kw,
            'battery_soc_percent': state.battery_soc_percent,
            'load_demand_kw': state.load_demand_kw,
            'grid_frequency_hz': state.grid_frequency_hz,
            'status': state.status,
            'timestamp': state.timestamp,
            'metadata': state.metadata
        })
    except Exception as e:
        logger.error(f"Error getting device state: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/devices/<device_id>/dispatch', methods=['POST'])
def dispatch_device(device_id: str):
    """Dispatch device with power setpoint"""
    try:
        data = request.get_json()
        power_kw = float(data.get('power_kw', 0.0))
        
        success = system.hardware.write_power_setpoint(device_id, power_kw)
        
        if success:
            return jsonify({
                'success': True,
                'device_id': device_id,
                'power_setpoint_kw': power_kw,
                'message': 'Dispatch command sent successfully'
            })
        else:
            return jsonify({'error': 'Failed to dispatch device'}), 500
            
    except Exception as e:
        logger.error(f"Error dispatching device: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/forecast', methods=['GET'])
def get_forecast():
    """Get demand forecast"""
    try:
        hours_ahead = int(request.args.get('hours', 24))
        
        if len(system.historical_demand) < 168:
            return jsonify({
                'error': 'Insufficient historical data (need at least 168 hours)'
            }), 400
        
        forecast = system.forecaster.predict(
            system.historical_demand[-168:],
            weather_data=None
        )
        
        # Limit to requested hours
        forecast = forecast[:hours_ahead]
        
        return jsonify({
            'forecast': [
                {
                    'timestamp': f.timestamp.isoformat(),
                    'predicted_demand_kw': f.predicted_demand_kw,
                    'confidence_lower': f.confidence_interval_lower,
                    'confidence_upper': f.confidence_interval_upper,
                    'accuracy_score': f.accuracy_score
                }
                for f in forecast
            ],
            'hours_ahead': len(forecast)
        })
    except Exception as e:
        logger.error(f"Error generating forecast: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/trading/signals', methods=['GET'])
def get_trading_signals():
    """Get current trading signals"""
    try:
        # Get current state
        device_states = system.hardware.get_all_device_states()
        
        if not device_states:
            return jsonify({'error': 'No devices connected'}), 400
        
        # Calculate aggregate state
        total_demand = sum(s.load_demand_kw for s in device_states.values())
        avg_battery_soc = sum(s.battery_soc_percent for s in device_states.values()) / len(device_states)
        total_solar = sum(s.power_output_kw for s in device_states.values())
        
        current_state = {
            'demand': total_demand,
            'battery_soc': avg_battery_soc,
            'solar_generation': total_solar,
            'grid_price': 0.12,  # Would fetch from oracle
            'timestamp': time.time()
        }
        
        market = MarketConditions(
            current_price=0.12,
            price_trend="stable",
            volatility=0.02,
            volume_24h=1000.0,
            timestamp=time.time()
        )
        
        opportunities = system.signal_generator.generate_opportunities(
            current_state,
            market,
            system.historical_demand[-720:] if len(system.historical_demand) >= 720 else system.historical_demand
        )
        
        return jsonify({
            'signals': [
                {
                    'action': opp.signal.action,
                    'amount_kwh': opp.signal.amount_kwh,
                    'price_per_kwh': opp.signal.price_per_kwh,
                    'confidence': opp.signal.confidence,
                    'reasoning': opp.signal.reasoning,
                    'expected_profit': opp.expected_profit,
                    'risk_level': opp.risk_level
                }
                for opp in opportunities
            ],
            'count': len(opportunities)
        })
    except Exception as e:
        logger.error(f"Error generating trading signals: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/trading/execute', methods=['POST'])
def execute_trade():
    """Execute a trade on Hedera"""
    try:
        data = request.get_json()
        action = data.get('action')  # "buy" or "sell"
        amount_kwh = float(data.get('amount_kwh', 0.0))
        price_per_kwh = float(data.get('price_per_kwh', 0.0))
        
        # In production, this would execute on Hedera
        # For now, return success
        return jsonify({
            'success': True,
            'transaction_id': 'mock_tx_id',
            'action': action,
            'amount_kwh': amount_kwh,
            'price_per_kwh': price_per_kwh,
            'total_cost': amount_kwh * price_per_kwh,
            'message': 'Trade executed successfully (mock)'
        })
    except Exception as e:
        logger.error(f"Error executing trade: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/system/status', methods=['GET'])
def get_system_status():
    """Get overall system status"""
    try:
        device_states = system.hardware.get_all_device_states()
        
        total_power = sum(s.power_output_kw for s in device_states.values())
        total_demand = sum(s.load_demand_kw for s in device_states.values())
        avg_battery_soc = sum(s.battery_soc_percent for s in device_states.values()) / max(1, len(device_states))
        
        online_devices = sum(1 for s in device_states.values() if s.status == "online")
        
        return jsonify({
            'status': 'operational',
            'devices': {
                'total': len(device_states),
                'online': online_devices,
                'offline': len(device_states) - online_devices
            },
            'power': {
                'total_generation_kw': total_power,
                'total_demand_kw': total_demand,
                'net_kw': total_power - total_demand
            },
            'battery': {
                'average_soc_percent': avg_battery_soc
            },
            'historical_data_points': len(system.historical_demand)
        })
    except Exception as e:
        logger.error(f"Error getting system status: {e}")
        return jsonify({'error': str(e)}), 500


@app.route('/api/system/optimize', methods=['POST'])
def trigger_optimization():
    """Manually trigger an optimization cycle"""
    try:
        import asyncio
        result = asyncio.run(system.run_optimization_cycle())
        
        return jsonify({
            'success': True,
            'result': result
        })
    except Exception as e:
        logger.error(f"Error running optimization: {e}")
        return jsonify({'error': str(e)}), 500


if __name__ == '__main__':
    # Initialize system (would be done properly in production)
    # system = initialize_grid_ai_system()
    
    # Run API server
    app.run(host='0.0.0.0', port=5000, debug=True)

