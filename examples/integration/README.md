# Integration Examples

This directory contains examples showing how all GRid AI components work together in an end-to-end system.

## Files

- **end_to_end_workflow.py** - Complete system integration
  - Coordinates all layers (hardware, AI, blockchain)
  - Optimization cycle execution
  - Continuous operation mode

- **rest_api.py** - REST API for system access
  - HTTP endpoints for devices, forecasts, trading
  - Frontend integration
  - System status and control

## System Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    GRid AI System                        │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────┐ │
│  │   Hardware   │───▶│  AI Engine   │───▶│ Hedera   │ │
│  │   Layer      │    │              │    │ Contracts│ │
│  │              │◀───│              │◀───│          │ │
│  └──────────────┘    └──────────────┘    └──────────┘ │
│         │                    │                 │       │
│         └────────────────────┴─────────────────┘       │
│                          │                              │
│                    ┌─────▼─────┐                        │
│                    │ REST API  │                        │
│                    └───────────┘                        │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

## Workflow

### 1. Data Collection
- PLC middleware reads device states (Modbus/OPC-UA/MQTT)
- Historical data stored for forecasting

### 2. AI Processing
- Demand forecasting (24-hour ahead)
- Optimization agent generates dispatch decisions
- Trading signal generator identifies opportunities

### 3. Blockchain Execution
- Trades executed on Hedera (HTS tokens)
- Settlement in <3 seconds
- Sub-cent transaction costs

### 4. Device Dispatch
- Power setpoints sent to devices
- Real-time control based on optimization

## Usage

### End-to-End Workflow

```python
from end_to_end_workflow import GRidAISystem

# Initialize system
system = GRidAISystem(
    hardware_manager,
    forecaster,
    optimizer,
    signal_generator,
    energy_token,
    marketplace
)

# Run one optimization cycle
result = await system.run_optimization_cycle()

# Or run continuously
await system.run_continuous(interval_seconds=300)
```

### REST API

```bash
# Start API server
python rest_api.py

# Get device states
curl http://localhost:5000/api/devices

# Get forecast
curl http://localhost:5000/api/forecast?hours=24

# Get trading signals
curl http://localhost:5000/api/trading/signals

# Dispatch device
curl -X POST http://localhost:5000/api/devices/solar_001/dispatch \
  -H "Content-Type: application/json" \
  -d '{"power_kw": 5.5}'
```

## API Endpoints

### Devices
- `GET /api/devices` - List all devices
- `GET /api/devices/{id}/state` - Get device state
- `POST /api/devices/{id}/dispatch` - Dispatch device

### Forecasting
- `GET /api/forecast?hours=24` - Get demand forecast

### Trading
- `GET /api/trading/signals` - Get trading signals
- `POST /api/trading/execute` - Execute trade

### System
- `GET /api/system/status` - Get system status
- `POST /api/system/optimize` - Trigger optimization

## Performance

- **Cycle Time:** <2 seconds end-to-end
- **API Latency:** <100ms per request
- **Throughput:** 100+ requests/second
- **Uptime:** >99.9% target

## Deployment

### Development
```bash
python rest_api.py
```

### Production
```bash
gunicorn -w 4 -b 0.0.0.0:5000 rest_api:app
```

### Docker
```dockerfile
FROM python:3.9
COPY . /app
WORKDIR /app
RUN pip install -r requirements.txt
CMD ["gunicorn", "-w", "4", "-b", "0.0.0.0:5000", "rest_api:app"]
```

## Security

- API authentication (JWT tokens)
- Rate limiting
- Input validation
- Error handling
- Logging and monitoring

## Monitoring

- System health checks
- Device status monitoring
- Trade execution tracking
- Performance metrics
- Error alerting

