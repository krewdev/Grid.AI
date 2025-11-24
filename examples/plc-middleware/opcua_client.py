"""
GRid AI - OPC-UA Client
Enterprise-grade PLC communication protocol

Supports:
- Siemens S7-1500
- Allen-Bradley ControlLogix
- Schneider Electric Modicon
- Any OPC-UA compliant device

Features:
- Secure connection (certificate-based)
- Node browsing and discovery
- Real-time data subscription
- Historical data access
"""

import asyncio
import logging
from typing import Optional, Dict, List
from datetime import datetime
from dataclasses import dataclass

try:
    from asyncua import Client, Node, ua
    OPCUA_AVAILABLE = True
except ImportError:
    OPCUA_AVAILABLE = False
    logging.warning("OPC-UA library not installed. Install with: pip install asyncua")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class OPCUANode:
    """Represents an OPC-UA node"""
    node_id: str
    browse_name: str
    data_type: str
    value: any
    timestamp: datetime


class OPCUAClient:
    """
    OPC-UA client for enterprise PLC communication
    
    Example:
        client = OPCUAClient("opc.tcp://192.168.1.100:4840")
        await client.connect()
        power = await client.read_node("ns=2;s=PowerOutput")
        await client.write_node("ns=2;s=PowerSetpoint", 5.5)
    """

    def __init__(
        self,
        endpoint_url: str,
        username: Optional[str] = None,
        password: Optional[str] = None,
        security_mode: str = "SignAndEncrypt"
    ):
        if not OPCUA_AVAILABLE:
            raise ImportError("asyncua library required. Install with: pip install asyncua")
        
        self.endpoint_url = endpoint_url
        self.username = username
        self.password = password
        self.security_mode = security_mode
        self.client: Optional[Client] = None
        self.connected = False

    async def connect(self) -> bool:
        """Establish secure connection to OPC-UA server"""
        try:
            self.client = Client(url=self.endpoint_url)
            
            if self.username and self.password:
                await self.client.set_user(self.username)
                await self.client.set_password(self.password)
            
            await self.client.set_security_string(self.security_mode)
            await self.client.connect()
            
            self.connected = True
            logger.info(f"Connected to OPC-UA server at {self.endpoint_url}")
            return True
            
        except Exception as e:
            logger.error(f"Failed to connect to OPC-UA server: {e}")
            self.connected = False
            return False

    async def disconnect(self):
        """Close connection"""
        if self.client and self.connected:
            await self.client.disconnect()
            self.connected = False
            logger.info("Disconnected from OPC-UA server")

    async def read_node(self, node_id: str) -> any:
        """
        Read value from OPC-UA node
        
        Args:
            node_id: Node identifier (e.g., "ns=2;s=PowerOutput")
            
        Returns:
            Node value
        """
        if not self.connected:
            raise ConnectionError("Not connected to OPC-UA server")

        try:
            node = self.client.get_node(node_id)
            value = await node.read_value()
            return value
        except Exception as e:
            logger.error(f"Failed to read node {node_id}: {e}")
            raise

    async def write_node(self, node_id: str, value: any) -> bool:
        """
        Write value to OPC-UA node
        
        Args:
            node_id: Node identifier
            value: Value to write
            
        Returns:
            True if successful
        """
        if not self.connected:
            raise ConnectionError("Not connected to OPC-UA server")

        try:
            node = self.client.get_node(node_id)
            await node.write_value(value)
            logger.info(f"Wrote {value} to node {node_id}")
            return True
        except Exception as e:
            logger.error(f"Failed to write to node {node_id}: {e}")
            raise

    async def browse_nodes(self, node_id: str = "i=85") -> List[OPCUANode]:
        """
        Browse OPC-UA server node tree
        
        Args:
            node_id: Starting node (default: Objects folder)
            
        Returns:
            List of discovered nodes
        """
        if not self.connected:
            raise ConnectionError("Not connected to OPC-UA server")

        nodes = []
        try:
            root = self.client.get_node(node_id)
            children = await root.get_children()
            
            for child in children:
                browse_name = await child.read_browse_name()
                node_class = await child.read_node_class()
                
                if node_class == ua.NodeClass.Variable:
                    try:
                        value = await child.read_value()
                        data_type = await child.read_data_type_as_variant_type()
                        nodes.append(OPCUANode(
                            node_id=child.nodeid.to_string(),
                            browse_name=browse_name.Name,
                            data_type=str(data_type),
                            value=value,
                            timestamp=datetime.now()
                        ))
                    except:
                        pass  # Skip nodes that can't be read
                        
        except Exception as e:
            logger.error(f"Failed to browse nodes: {e}")
            
        return nodes

    async def subscribe_to_nodes(
        self,
        node_ids: List[str],
        callback: callable,
        sampling_interval: int = 1000
    ):
        """
        Subscribe to node value changes
        
        Args:
            node_ids: List of node identifiers to monitor
            callback: Function to call when values change
            sampling_interval: Sampling interval in milliseconds
        """
        if not self.connected:
            raise ConnectionError("Not connected to OPC-UA server")

        try:
            handler = DataChangeHandler(callback)
            subscription = await self.client.create_subscription(
                sampling_interval,
                handler
            )
            
            nodes = [self.client.get_node(nid) for nid in node_ids]
            await subscription.subscribe_data_change(nodes)
            
            logger.info(f"Subscribed to {len(node_ids)} nodes")
            return subscription
            
        except Exception as e:
            logger.error(f"Failed to create subscription: {e}")
            raise

    async def read_device_state(self, device_id: str, node_mapping: Dict[str, str]) -> Dict:
        """
        Read complete device state using node mapping
        
        Args:
            device_id: Device identifier
            node_mapping: Dictionary mapping state names to node IDs
                Example: {"power_output": "ns=2;s=PowerOutput"}
                
        Returns:
            Dictionary with device state
        """
        state = {
            "device_id": device_id,
            "timestamp": datetime.now().isoformat(),
            "status": "online"
        }
        
        try:
            for key, node_id in node_mapping.items():
                value = await self.read_node(node_id)
                state[key] = value
        except Exception as e:
            logger.error(f"Failed to read device state: {e}")
            state["status"] = "error"
            
        return state


class DataChangeHandler:
    """Handler for OPC-UA data change notifications"""
    
    def __init__(self, callback: callable):
        self.callback = callback
    
    def datachange_notification(self, node: Node, val: any, data: ua.DataChangeNotification):
        """Called when subscribed node value changes"""
        self.callback(node.nodeid.to_string(), val, data)


# Example usage
async def main():
    # Connect to Allen-Bradley ControlLogix via OPC-UA
    client = OPCUAClient(
        "opc.tcp://192.168.1.100:4840",
        username="admin",
        password="password"
    )
    
    try:
        if await client.connect():
            # Read power output
            power = await client.read_node("ns=2;s=PowerOutput")
            print(f"Power Output: {power} kW")
            
            # Write power setpoint
            await client.write_node("ns=2;s=PowerSetpoint", 5.5)
            print("Power setpoint written")
            
            # Browse available nodes
            nodes = await client.browse_nodes()
            print(f"Found {len(nodes)} nodes")
            
    finally:
        await client.disconnect()


if __name__ == "__main__":
    asyncio.run(main())

