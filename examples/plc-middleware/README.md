# PLC Middleware Examples

This directory contains examples of GRid AI's hardware integration layer for connecting to legacy PLC systems and modern IoT devices.

## Files

- **modbus_client.py** - Modbus TCP/IP client
  - Supports Siemens S7-1200, Allen-Bradley CompactLogix
  - Read/write holding registers and coils
  - Automatic retry with exponential backoff
  - Connection pooling

- **opcua_client.py** - OPC-UA client for enterprise PLCs
  - Supports Siemens S7-1500, Allen-Bradley ControlLogix, Schneider Modicon
  - Secure certificate-based connections
  - Node browsing and discovery
  - Real-time data subscriptions

- **mqtt_subscriber.py** - MQTT client for cloud-native devices
  - Supports Tesla PowerWall, Sunrun systems, generic IoT
  - Real-time data streaming
  - Topic filtering with wildcards
  - QoS levels for reliability

- **hardware_abstraction.py** - Unified hardware abstraction layer
  - Common API for all protocols
  - Protocol-agnostic device management
  - Multi-device coordination

## Prerequisites

```bash
pip install pymodbus asyncua paho-mqtt
```

## Protocol Support

### Modbus TCP/IP
- **Use Case:** Legacy industrial PLCs
- **Devices:** Siemens S7-1200, Allen-Bradley CompactLogix
- **Latency:** <100ms per read/write
- **Security:** TLS optional (recommended for production)

### OPC-UA
- **Use Case:** Enterprise-grade PLCs
- **Devices:** Siemens S7-1500, Allen-Bradley ControlLogix, Schneider Modicon
- **Latency:** <200ms per read/write
- **Security:** Certificate-based, encrypted by default

### MQTT
- **Use Case:** Cloud-native devices, IoT sensors
- **Devices:** Tesla PowerWall, Sunrun, generic MQTT sensors
- **Latency:** <50ms (real-time streaming)
- **Security:** TLS, username/password authentication

## Usage Examples

### Modbus Example

```python
from modbus_client import ModbusClient

client = ModbusClient("192.168.1.100", port=502)
if client.connect():
    state = client.read_device_state("solar_panel_001")
    print(f"Power: {state.power_output_kw} kW")
    client.write_power_setpoint(5.5)
    client.disconnect()
```

### OPC-UA Example

```python
from opcua_client import OPCUAClient
import asyncio

async def main():
    client = OPCUAClient("opc.tcp://192.168.1.100:4840")
    await client.connect()
    power = await client.read_node("ns=2;s=PowerOutput")
    await client.write_node("ns=2;s=PowerSetpoint", 5.5)
    await client.disconnect()

asyncio.run(main())
```

### MQTT Example

```python
from mqtt_subscriber import MQTTSubscriber

def handle_reading(topic, data):
    print(f"{topic}: {data}")

subscriber = MQTTSubscriber("broker.example.com", 1883)
subscriber.subscribe("solar/+/power", handle_reading)
subscriber.start()
```

### Unified Hardware Manager

```python
from hardware_abstraction import HardwareManager, ModbusInterface, OPCUAInterface

manager = HardwareManager()
manager.add_device("solar_001", ModbusInterface("192.168.1.100"))
manager.add_device("battery_001", OPCUAInterface("opc.tcp://...", node_map))

state = manager.read_device_state("solar_001")
manager.write_power_setpoint("solar_001", 5.5)
```

## Integration with GRid AI

The hardware abstraction layer integrates with:

1. **AI Optimization Engine** - Receives real-time device states for forecasting
2. **Hedera Smart Contracts** - Triggers token minting when energy is generated
3. **REST API** - Provides HTTP interface for frontend and external systems

## Performance Targets

- **Read latency:** <100ms (Modbus), <200ms (OPC-UA), <50ms (MQTT)
- **Write latency:** <100ms (Modbus), <200ms (OPC-UA), <50ms (MQTT)
- **Connection reliability:** >99.9% uptime
- **Error recovery:** Automatic retry with exponential backoff

## Security Considerations

- **Modbus:** Use TLS in production, implement device authentication
- **OPC-UA:** Certificate-based security, encrypted by default
- **MQTT:** TLS required, username/password or certificate authentication
- **Command validation:** Whitelist allowed commands, validate all inputs

## Device Compatibility

Tested with:
- Siemens S7-1200, S7-1500
- Allen-Bradley CompactLogix, ControlLogix
- Schneider Electric Modicon
- Generic Modbus TCP devices
- Tesla PowerWall (via MQTT)
- Sunrun solar systems (via MQTT)

## References

- [Modbus Protocol Specification](https://modbus.org/specs.php)
- [OPC-UA Specification](https://opcfoundation.org/about/opc-technologies/opc-ua/)
- [MQTT Protocol Specification](https://mqtt.org/mqtt-specification/)

