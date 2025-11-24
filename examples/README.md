# GRid AI Technical Code Examples

This directory contains complete, production-ready code examples demonstrating GRid AI's technical architecture and implementation.

## Overview

GRid AI integrates three core layers:

1. **Hardware Integration Layer** - PLC middleware for legacy industrial systems
2. **AI Optimization Layer** - Machine learning for forecasting and optimization
3. **Blockchain Settlement Layer** - Hedera smart contracts for P2P energy trading

## Directory Structure

```
examples/
├── hedera-contracts/      # Hedera smart contracts (TypeScript)
├── plc-middleware/        # PLC integration (Python)
├── ai-engine/            # AI optimization (Python/PyTorch)
└── integration/          # End-to-end system integration
```

## Quick Start

### Prerequisites

**For Hedera Contracts:**
```bash
npm install @hashgraph/sdk
```

**For PLC Middleware:**
```bash
pip install pymodbus asyncua paho-mqtt
```

**For AI Engine:**
```bash
pip install torch numpy pandas
```

**For Integration:**
```bash
pip install flask flask-cors
```

### Running Examples

1. **Hardware Integration:**
   ```bash
   cd plc-middleware
   python modbus_client.py
   ```

2. **AI Forecasting:**
   ```bash
   cd ai-engine
   python demand_forecast.py
   ```

3. **Complete System:**
   ```bash
   cd integration
   python end_to_end_workflow.py
   ```

4. **REST API:**
   ```bash
   cd integration
   python rest_api.py
   # API available at http://localhost:5000
   ```

## Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    GRid AI System                        │
├─────────────────────────────────────────────────────────┤
│                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────┐ │
│  │   Hardware   │───▶│  AI Engine   │───▶│ Hedera   │ │
│  │   Layer      │    │              │    │ Contracts│ │
│  │              │◀───│              │◀───│          │ │
│  │ Modbus       │    │ Forecasting  │    │ HTS Token│ │
│  │ OPC-UA       │    │ Optimization │    │ Trading  │ │
│  │ MQTT         │    │ Signals      │    │ Platform │ │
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

## Key Features

### Hardware Integration
- **Modbus TCP/IP:** Legacy PLC support (Siemens, Allen-Bradley)
- **OPC-UA:** Enterprise-grade PLC communication
- **MQTT:** Cloud-native devices (Tesla PowerWall, Sunrun)
- **Unified API:** Protocol-agnostic device management

### AI Optimization
- **LSTM Forecasting:** 24-hour ahead demand prediction (≥85% accuracy)
- **RL Agent:** Deep Q-Network for dispatch optimization
- **Trading Signals:** Buy/sell recommendations with risk assessment
- **Cost Savings:** 8%+ reduction vs baseline

### Blockchain Settlement
- **HTS Tokens:** ERC-3643 compliant energy tokens
- **P2P Trading:** Automated marketplace with escrow
- **Sub-Cent Fees:** <$0.0001 per transaction
- **Fast Settlement:** <3 seconds finality

## Performance Targets

- **PLC Read/Write:** <100ms latency
- **AI Inference:** <500ms latency
- **Trade Settlement:** <3 seconds
- **System Uptime:** >99.9%

## Documentation

Each subdirectory contains detailed README files with:
- Installation instructions
- Usage examples
- API documentation
- Performance benchmarks
- Integration guidelines

## Support

For questions or issues:
- Review individual README files in each directory
- Check code comments for implementation details
- Refer to main grant application document for architecture overview

## License

Code examples provided for grant application demonstration purposes.

