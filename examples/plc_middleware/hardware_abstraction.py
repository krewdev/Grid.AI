"""
GRid AI - Hardware Abstraction Layer
Unified interface for multiple PLC protocols

Provides a common API for:
- Modbus TCP/IP
- OPC-UA
- MQTT

This allows GRid AI to work with any PLC device regardless of protocol.
"""

from abc import ABC, abstractmethod
from typing import Dict, Optional
from dataclasses import dataclass
from datetime import datetime

from examples.plc_middleware.modbus_client import ModbusClient, DeviceState as ModbusDeviceState
from examples.plc_middleware.opcua_client import OPCUAClient
from examples.plc_middleware.mqtt_subscriber import MQTTSubscriber, SensorReading


@dataclass
class UnifiedDeviceState:
    """Unified device state across all protocols"""
    device_id: str
    protocol: str  # "modbus", "opcua", "mqtt"
    power_output_kw: float
    battery_soc_percent: float
    load_demand_kw: float
    grid_frequency_hz: float
    timestamp: float
    status: str  # "online", "offline", "error"
    metadata: Dict  # Protocol-specific data


class HardwareInterface(ABC):
    """Abstract base class for hardware interfaces"""
    
    @abstractmethod
    def connect(self) -> bool:
        """Establish connection to device"""
        pass
    
    @abstractmethod
    def disconnect(self):
        """Close connection"""
        pass
    
    @abstractmethod
    def read_state(self, device_id: str) -> UnifiedDeviceState:
        """Read current device state"""
        pass
    
    @abstractmethod
    def write_power_setpoint(self, power_kw: float) -> bool:
        """Write power setpoint to device"""
        pass


class ModbusInterface(HardwareInterface):
    """Modbus TCP/IP interface"""
    
    def __init__(self, host: str, port: int = 502, unit_id: int = 1):
        self.client = ModbusClient(host, port, unit_id)
        self.protocol = "modbus"
    
    def connect(self) -> bool:
        return self.client.connect()
    
    def disconnect(self):
        self.client.disconnect()
    
    def read_state(self, device_id: str) -> UnifiedDeviceState:
        modbus_state = self.client.read_device_state(device_id)
        
        return UnifiedDeviceState(
            device_id=device_id,
            protocol=self.protocol,
            power_output_kw=modbus_state.power_output_kw,
            battery_soc_percent=modbus_state.battery_soc_percent,
            load_demand_kw=modbus_state.load_demand_kw,
            grid_frequency_hz=modbus_state.grid_frequency_hz,
            timestamp=modbus_state.timestamp,
            status=modbus_state.status,
            metadata={"host": self.client.host, "port": self.client.port}
        )
    
    def write_power_setpoint(self, power_kw: float) -> bool:
        return self.client.write_power_setpoint(power_kw)


class OPCUAInterface(HardwareInterface):
    """OPC-UA interface"""
    
    def __init__(self, endpoint_url: str, node_mapping: Dict[str, str]):
        self.client = OPCUAClient(endpoint_url)
        self.node_mapping = node_mapping
        self.protocol = "opcua"
        self._connected = False
    
    async def _connect_async(self) -> bool:
        return await self.client.connect()
    
    def connect(self) -> bool:
        import asyncio
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        self._connected = loop.run_until_complete(self._connect_async())
        return self._connected
    
    def disconnect(self):
        import asyncio
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        loop.run_until_complete(self.client.disconnect())
        self._connected = False
    
    def read_state(self, device_id: str) -> UnifiedDeviceState:
        import asyncio
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        state_dict = loop.run_until_complete(
            self.client.read_device_state(device_id, self.node_mapping)
        )
        
        return UnifiedDeviceState(
            device_id=device_id,
            protocol=self.protocol,
            power_output_kw=state_dict.get("power_output", 0.0),
            battery_soc_percent=state_dict.get("battery_soc", 0.0),
            load_demand_kw=state_dict.get("load_demand", 0.0),
            grid_frequency_hz=state_dict.get("grid_frequency", 0.0),
            timestamp=state_dict.get("timestamp", 0.0),
            status=state_dict.get("status", "error"),
            metadata={"endpoint": self.client.endpoint_url}
        )
    
    def write_power_setpoint(self, power_kw: float) -> bool:
        import asyncio
        try:
            loop = asyncio.get_event_loop()
        except RuntimeError:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
        
        return loop.run_until_complete(
            self.client.write_node(self.node_mapping["power_setpoint"], power_kw)
        )


class MQTTInterface(HardwareInterface):
    """MQTT interface for cloud-native devices"""
    
    def __init__(self, broker_host: str, broker_port: int = 1883, device_id: str = None):
        self.subscriber = MQTTSubscriber(broker_host, broker_port)
        self.device_id = device_id
        self.protocol = "mqtt"
        self.current_state: Optional[UnifiedDeviceState] = None
        self._setup_subscriptions()
    
    def _setup_subscriptions(self):
        """Subscribe to device data topics"""
        self.subscriber.subscribe(
            f"device/{self.device_id}/state",
            self._handle_state_update
        )
    
    def _handle_state_update(self, topic: str, data: dict):
        """Handle state update from MQTT"""
        self.current_state = UnifiedDeviceState(
            device_id=self.device_id or data.get("device_id", "unknown"),
            protocol=self.protocol,
            power_output_kw=data.get("power_output_kw", 0.0),
            battery_soc_percent=data.get("battery_soc_percent", 0.0),
            load_demand_kw=data.get("load_demand_kw", 0.0),
            grid_frequency_hz=data.get("grid_frequency_hz", 0.0),
            timestamp=data.get("timestamp", 0.0),
            status=data.get("status", "online"),
            metadata={"topic": topic}
        )
    
    def connect(self) -> bool:
        self.subscriber.start()
        return self.subscriber.connected
    
    def disconnect(self):
        self.subscriber.stop()
    
    def read_state(self, device_id: str) -> UnifiedDeviceState:
        if self.current_state:
            return self.current_state
        
        # Return default state if no data received yet
        return UnifiedDeviceState(
            device_id=device_id,
            protocol=self.protocol,
            power_output_kw=0.0,
            battery_soc_percent=0.0,
            load_demand_kw=0.0,
            grid_frequency_hz=0.0,
            timestamp=0.0,
            status="offline",
            metadata={}
        )
    
    def write_power_setpoint(self, power_kw: float) -> bool:
        # MQTT devices typically publish commands, not direct writes
        # This would publish to a command topic
        import paho.mqtt.publish as publish
        try:
            publish.single(
                f"device/{self.device_id}/command/power_setpoint",
                payload=str(power_kw),
                hostname=self.subscriber.broker_host,
                port=self.subscriber.broker_port
            )
            return True
        except Exception as e:
            print(f"Failed to write power setpoint via MQTT: {e}")
            return False


class HardwareManager:
    """
    Manages multiple hardware interfaces with unified API
    
    Example:
        manager = HardwareManager()
        manager.add_device("solar_001", ModbusInterface("192.168.1.100"))
        manager.add_device("battery_001", OPCUAInterface("opc.tcp://...", node_map))
        manager.add_device("ev_001", MQTTInterface("broker.com", device_id="ev_001"))
        
        state = manager.read_device_state("solar_001")
        manager.write_power_setpoint("solar_001", 5.5)
    """
    
    def __init__(self):
        self.devices: Dict[str, HardwareInterface] = {}
    
    def add_device(self, device_id: str, interface: HardwareInterface):
        """Add a device with its hardware interface"""
        self.devices[device_id] = interface
        interface.connect()
    
    def remove_device(self, device_id: str):
        """Remove a device"""
        if device_id in self.devices:
            self.devices[device_id].disconnect()
            del self.devices[device_id]
    
    def read_device_state(self, device_id: str) -> Optional[UnifiedDeviceState]:
        """Read state from any device regardless of protocol"""
        if device_id not in self.devices:
            return None
        
        interface = self.devices[device_id]
        return interface.read_state(device_id)
    
    def write_power_setpoint(self, device_id: str, power_kw: float) -> bool:
        """Write power setpoint to any device"""
        if device_id not in self.devices:
            return False
        
        interface = self.devices[device_id]
        return interface.write_power_setpoint(power_kw)
    
    def get_all_device_states(self) -> Dict[str, UnifiedDeviceState]:
        """Get states from all connected devices"""
        states = {}
        for device_id in self.devices:
            state = self.read_device_state(device_id)
            if state:
                states[device_id] = state
        return states
    
    def disconnect_all(self):
        """Disconnect all devices"""
        for device_id, interface in self.devices.items():
            interface.disconnect()


# Example usage
if __name__ == "__main__":
    manager = HardwareManager()
    
    # Add Modbus device (Siemens S7-1200)
    manager.add_device(
        "solar_panel_001",
        ModbusInterface("192.168.1.100", port=502)
    )
    
    # Add OPC-UA device (Allen-Bradley ControlLogix)
    node_mapping = {
        "power_output": "ns=2;s=PowerOutput",
        "battery_soc": "ns=2;s=BatterySOC",
        "load_demand": "ns=2;s=LoadDemand",
        "grid_frequency": "ns=2;s=GridFrequency",
        "power_setpoint": "ns=2;s=PowerSetpoint"
    }
    manager.add_device(
        "battery_system_001",
        OPCUAInterface("opc.tcp://192.168.1.101:4840", node_mapping)
    )
    
    # Add MQTT device (Tesla PowerWall)
    manager.add_device(
        "powerwall_001",
        MQTTInterface("broker.example.com", device_id="powerwall_001")
    )
    
    # Read states from all devices
    states = manager.get_all_device_states()
    for device_id, state in states.items():
        print(f"{device_id}: {state.power_output_kw} kW, {state.battery_soc_percent}% SOC")
    
    # Write power setpoint
    manager.write_power_setpoint("solar_panel_001", 5.5)
    
    # Cleanup
    manager.disconnect_all()

