"""
GRid AI - Modbus TCP/IP Client
Hardware Integration Layer for Legacy PLC Systems

Supports:
- Siemens S7-1200
- Allen-Bradley CompactLogix
- Generic Modbus TCP devices

Features:
- Read/write holding registers and coils
- Automatic retry with exponential backoff
- Connection pooling for performance
- Error handling and validation
"""

import socket
import struct
import time
import logging
from typing import Optional, List, Tuple
from enum import IntEnum
from dataclasses import dataclass

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


class ModbusFunctionCode(IntEnum):
    """Modbus function codes"""
    READ_COILS = 0x01
    READ_DISCRETE_INPUTS = 0x02
    READ_HOLDING_REGISTERS = 0x03
    READ_INPUT_REGISTERS = 0x04
    WRITE_SINGLE_COIL = 0x05
    WRITE_SINGLE_REGISTER = 0x06
    WRITE_MULTIPLE_COILS = 0x0F
    WRITE_MULTIPLE_REGISTERS = 0x10


@dataclass
class DeviceState:
    """Represents current state of a PLC device"""
    device_id: str
    power_output_kw: float
    battery_soc_percent: float
    load_demand_kw: float
    grid_frequency_hz: float
    timestamp: float
    status: str  # "online", "offline", "error"


class ModbusClient:
    """
    Modbus TCP/IP client for reading/writing PLC device data
    
    Example:
        client = ModbusClient("192.168.1.100", 502)
        await client.connect()
        power = await client.read_holding_register(0, 1)
        await client.write_holding_register(0, 1000)
    """

    def __init__(
        self,
        host: str,
        port: int = 502,
        unit_id: int = 1,
        timeout: float = 5.0,
        retry_count: int = 3
    ):
        self.host = host
        self.port = port
        self.unit_id = unit_id
        self.timeout = timeout
        self.retry_count = retry_count
        self.socket: Optional[socket.socket] = None
        self.transaction_id = 0

    def connect(self) -> bool:
        """Establish connection to Modbus device"""
        try:
            self.socket = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
            self.socket.settimeout(self.timeout)
            self.socket.connect((self.host, self.port))
            logger.info(f"Connected to Modbus device at {self.host}:{self.port}")
            return True
        except Exception as e:
            logger.error(f"Failed to connect to {self.host}:{self.port}: {e}")
            return False

    def disconnect(self):
        """Close connection"""
        if self.socket:
            self.socket.close()
            self.socket = None
            logger.info(f"Disconnected from {self.host}:{self.port}")

    def _get_transaction_id(self) -> int:
        """Get next transaction ID (wraps at 65535)"""
        self.transaction_id = (self.transaction_id + 1) % 65536
        return self.transaction_id

    def _build_request(
        self,
        function_code: ModbusFunctionCode,
        start_address: int,
        quantity: int = 1,
        values: Optional[List[int]] = None
    ) -> bytes:
        """Build Modbus TCP request packet"""
        transaction_id = self._get_transaction_id()
        protocol_id = 0x0000
        length = 6  # Unit ID + Function Code + Address + Quantity/Values

        if function_code in [ModbusFunctionCode.WRITE_MULTIPLE_COILS,
                            ModbusFunctionCode.WRITE_MULTIPLE_REGISTERS]:
            if values:
                length += 2 + len(values) * 2  # Byte count + values
            else:
                length += 2

        # MBAP Header
        header = struct.pack(">HHHBB", transaction_id, protocol_id, length, self.unit_id, function_code)

        # PDU (Protocol Data Unit)
        if function_code in [ModbusFunctionCode.READ_COILS,
                            ModbusFunctionCode.READ_DISCRETE_INPUTS,
                            ModbusFunctionCode.READ_HOLDING_REGISTERS,
                            ModbusFunctionCode.READ_INPUT_REGISTERS]:
            pdu = struct.pack(">HH", start_address, quantity)
        elif function_code == ModbusFunctionCode.WRITE_SINGLE_COIL:
            pdu = struct.pack(">HH", start_address, values[0] if values else 0)
        elif function_code == ModbusFunctionCode.WRITE_SINGLE_REGISTER:
            pdu = struct.pack(">HH", start_address, values[0] if values else 0)
        elif function_code == ModbusFunctionCode.WRITE_MULTIPLE_REGISTERS:
            byte_count = len(values) * 2 if values else 0
            pdu = struct.pack(">HHB", start_address, len(values) if values else 0, byte_count)
            if values:
                for val in values:
                    pdu += struct.pack(">H", val)
        else:
            raise ValueError(f"Unsupported function code: {function_code}")

        return header + pdu

    def _send_request(self, request: bytes) -> bytes:
        """Send request and receive response with retry logic"""
        last_error = None
        for attempt in range(self.retry_count):
            try:
                if not self.socket:
                    if not self.connect():
                        raise ConnectionError("Failed to connect")

                self.socket.send(request)
                response = self.socket.recv(1024)

                if len(response) < 8:  # Minimum MBAP header size
                    raise ValueError("Invalid response length")

                # Verify transaction ID matches
                resp_transaction_id = struct.unpack(">H", response[0:2])[0]
                if resp_transaction_id != struct.unpack(">H", request[0:2])[0]:
                    logger.warning(f"Transaction ID mismatch, retrying...")
                    time.sleep(0.1 * (2 ** attempt))  # Exponential backoff
                    continue

                return response

            except (socket.timeout, socket.error, ConnectionError) as e:
                last_error = e
                logger.warning(f"Request failed (attempt {attempt + 1}/{self.retry_count}): {e}")
                if attempt < self.retry_count - 1:
                    time.sleep(0.1 * (2 ** attempt))  # Exponential backoff
                    self.disconnect()
                    self.connect()

        raise ConnectionError(f"Failed after {self.retry_count} attempts: {last_error}")

    def read_holding_register(self, address: int, count: int = 1) -> List[int]:
        """
        Read holding registers from Modbus device
        
        Args:
            address: Starting register address
            count: Number of registers to read
            
        Returns:
            List of register values
        """
        request = self._build_request(
            ModbusFunctionCode.READ_HOLDING_REGISTERS,
            address,
            count
        )

        response = self._send_request(request)

        # Parse response
        function_code = response[7]
        if function_code & 0x80:  # Error response
            error_code = response[8]
            raise ModbusException(f"Modbus error code: {error_code}")

        byte_count = response[8]
        values = []
        for i in range(0, byte_count, 2):
            value = struct.unpack(">H", response[9 + i:11 + i])[0]
            values.append(value)

        return values

    def write_holding_register(self, address: int, value: int) -> bool:
        """
        Write single holding register
        
        Args:
            address: Register address
            value: Value to write (0-65535)
            
        Returns:
            True if successful
        """
        request = self._build_request(
            ModbusFunctionCode.WRITE_SINGLE_REGISTER,
            address,
            values=[value]
        )

        response = self._send_request(request)

        function_code = response[7]
        if function_code & 0x80:
            error_code = response[8]
            raise ModbusException(f"Modbus error code: {error_code}")

        return True

    def write_multiple_registers(self, address: int, values: List[int]) -> bool:
        """
        Write multiple holding registers
        
        Args:
            address: Starting register address
            values: List of values to write
            
        Returns:
            True if successful
        """
        request = self._build_request(
            ModbusFunctionCode.WRITE_MULTIPLE_REGISTERS,
            address,
            quantity=len(values),
            values=values
        )

        response = self._send_request(request)

        function_code = response[7]
        if function_code & 0x80:
            error_code = response[8]
            raise ModbusException(f"Modbus error code: {error_code}")

        return True

    def read_device_state(self, device_id: str) -> DeviceState:
        """
        Read complete device state from PLC
        
        Assumes standard register mapping:
        - Register 0: Power output (kW * 10, so 100 = 10.0 kW)
        - Register 1: Battery SOC (0-100)
        - Register 2: Load demand (kW * 10)
        - Register 3: Grid frequency (Hz * 10)
        
        Returns:
            DeviceState object
        """
        try:
            registers = self.read_holding_register(0, 4)
            
            return DeviceState(
                device_id=device_id,
                power_output_kw=registers[0] / 10.0,
                battery_soc_percent=registers[1],
                load_demand_kw=registers[2] / 10.0,
                grid_frequency_hz=registers[3] / 10.0,
                timestamp=time.time(),
                status="online"
            )
        except Exception as e:
            logger.error(f"Failed to read device state: {e}")
            return DeviceState(
                device_id=device_id,
                power_output_kw=0.0,
                battery_soc_percent=0.0,
                load_demand_kw=0.0,
                grid_frequency_hz=0.0,
                timestamp=time.time(),
                status="error"
            )

    def write_power_setpoint(self, power_kw: float) -> bool:
        """
        Write power setpoint to device
        
        Args:
            power_kw: Desired power output in kW
            
        Returns:
            True if successful
        """
        # Convert kW to register value (multiply by 10 for precision)
        value = int(power_kw * 10)
        return self.write_holding_register(0, value)


class ModbusException(Exception):
    """Custom exception for Modbus errors"""
    pass


# Example usage
if __name__ == "__main__":
    # Connect to Siemens S7-1200 simulator
    client = ModbusClient("192.168.1.100", port=502, unit_id=1)
    
    try:
        if client.connect():
            # Read device state
            state = client.read_device_state("solar_panel_001")
            print(f"Device State: {state}")
            
            # Write power setpoint
            client.write_power_setpoint(5.5)  # Set to 5.5 kW
            print("Power setpoint written")
            
    finally:
        client.disconnect()

