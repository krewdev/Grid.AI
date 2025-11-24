"""
GRid AI - MQTT Subscriber
Real-time sensor data ingestion for cloud-native devices

Supports:
- Tesla PowerWall
- Sunrun solar systems
- Generic MQTT-enabled sensors
- IoT devices

Features:
- Real-time data streaming
- Topic filtering and routing
- QoS levels for reliability
- Automatic reconnection
"""

import paho.mqtt.client as mqtt
import json
import logging
import time
from typing import Dict, Callable, Optional
from dataclasses import dataclass, asdict
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class SensorReading:
    """Represents a sensor reading from MQTT"""
    device_id: str
    sensor_type: str  # "power", "battery", "temperature", etc.
    value: float
    unit: str
    timestamp: float
    topic: str


class MQTTSubscriber:
    """
    MQTT client for subscribing to sensor data
    
    Example:
        subscriber = MQTTSubscriber("broker.example.com", 1883)
        subscriber.subscribe("solar/+/power", callback_function)
        subscriber.start()
    """

    def __init__(
        self,
        broker_host: str,
        broker_port: int = 1883,
        client_id: Optional[str] = None,
        username: Optional[str] = None,
        password: Optional[str] = None,
        keepalive: int = 60
    ):
        self.broker_host = broker_host
        self.broker_port = broker_port
        self.client_id = client_id or f"grid_ai_{int(time.time())}"
        self.username = username
        self.password = password
        self.keepalive = keepalive
        
        self.client = mqtt.Client(client_id=self.client_id)
        self.client.on_connect = self._on_connect
        self.client.on_message = self._on_message
        self.client.on_disconnect = self._on_disconnect
        
        if self.username and self.password:
            self.client.username_pw_set(self.username, self.password)
        
        self.subscriptions: Dict[str, Callable] = {}
        self.connected = False

    def _on_connect(self, client, userdata, flags, rc):
        """Callback when connected to MQTT broker"""
        if rc == 0:
            self.connected = True
            logger.info(f"Connected to MQTT broker at {self.broker_host}:{self.broker_port}")
            
            # Resubscribe to all topics
            for topic, callback in self.subscriptions.items():
                client.subscribe(topic, qos=1)
                logger.info(f"Subscribed to topic: {topic}")
        else:
            logger.error(f"Failed to connect to MQTT broker, return code: {rc}")
            self.connected = False

    def _on_message(self, client, userdata, msg):
        """Callback when message received"""
        try:
            topic = msg.topic
            payload = msg.payload.decode('utf-8')
            
            # Find matching subscription (supports wildcards)
            callback = None
            for sub_topic, cb in self.subscriptions.items():
                if self._topic_matches(sub_topic, topic):
                    callback = cb
                    break
            
            if callback:
                # Parse JSON payload if possible
                try:
                    data = json.loads(payload)
                    callback(topic, data)
                except json.JSONDecodeError:
                    # If not JSON, pass raw payload
                    callback(topic, payload)
            else:
                logger.warning(f"No callback registered for topic: {topic}")
                
        except Exception as e:
            logger.error(f"Error processing MQTT message: {e}")

    def _on_disconnect(self, client, userdata, rc):
        """Callback when disconnected from MQTT broker"""
        self.connected = False
        logger.warning(f"Disconnected from MQTT broker (rc: {rc})")

    def _topic_matches(self, pattern: str, topic: str) -> bool:
        """Check if topic matches pattern (supports + and # wildcards)"""
        pattern_parts = pattern.split('/')
        topic_parts = topic.split('/')
        
        if len(pattern_parts) != len(topic_parts):
            # Check for # wildcard (multi-level)
            if '#' in pattern:
                pattern_idx = pattern_parts.index('#')
                return pattern_parts[:pattern_idx] == topic_parts[:pattern_idx]
            return False
        
        for p, t in zip(pattern_parts, topic_parts):
            if p == '#':
                return True
            if p == '+':
                continue
            if p != t:
                return False
        return True

    def connect(self) -> bool:
        """Connect to MQTT broker"""
        try:
            self.client.connect(self.broker_host, self.broker_port, self.keepalive)
            self.client.loop_start()
            time.sleep(1)  # Wait for connection
            return self.connected
        except Exception as e:
            logger.error(f"Failed to connect to MQTT broker: {e}")
            return False

    def disconnect(self):
        """Disconnect from MQTT broker"""
        self.client.loop_stop()
        self.client.disconnect()
        self.connected = False
        logger.info("Disconnected from MQTT broker")

    def subscribe(self, topic: str, callback: Callable, qos: int = 1):
        """
        Subscribe to MQTT topic
        
        Args:
            topic: MQTT topic (supports + and # wildcards)
            callback: Function to call when message received
                     Signature: callback(topic: str, data: dict|str)
            qos: Quality of Service level (0, 1, or 2)
        """
        self.subscriptions[topic] = callback
        
        if self.connected:
            self.client.subscribe(topic, qos=qos)
            logger.info(f"Subscribed to topic: {topic} (QoS: {qos})")

    def unsubscribe(self, topic: str):
        """Unsubscribe from MQTT topic"""
        if topic in self.subscriptions:
            del self.subscriptions[topic]
            if self.connected:
                self.client.unsubscribe(topic)
                logger.info(f"Unsubscribed from topic: {topic}")

    def start(self):
        """Start MQTT client (connect and begin listening)"""
        if not self.connected:
            self.connect()

    def stop(self):
        """Stop MQTT client"""
        self.disconnect()


# Example usage and data handlers
def handle_power_reading(topic: str, data: dict):
    """Example callback for power sensor readings"""
    device_id = topic.split('/')[1]  # Extract device ID from topic
    reading = SensorReading(
        device_id=device_id,
        sensor_type="power",
        value=data.get("power_kw", 0.0),
        unit="kW",
        timestamp=time.time(),
        topic=topic
    )
    print(f"Power reading from {device_id}: {reading.value} {reading.unit}")


def handle_battery_reading(topic: str, data: dict):
    """Example callback for battery sensor readings"""
    device_id = topic.split('/')[1]
    reading = SensorReading(
        device_id=device_id,
        sensor_type="battery",
        value=data.get("soc_percent", 0.0),
        unit="%",
        timestamp=time.time(),
        topic=topic
    )
    print(f"Battery SOC from {device_id}: {reading.value} {reading.unit}")


if __name__ == "__main__":
    # Connect to MQTT broker
    subscriber = MQTTSubscriber(
        broker_host="broker.example.com",
        broker_port=1883,
        username="grid_ai",
        password="password"
    )
    
    # Subscribe to power readings from all devices
    subscriber.subscribe("solar/+/power", handle_power_reading)
    
    # Subscribe to battery readings
    subscriber.subscribe("battery/+/soc", handle_battery_reading)
    
    # Subscribe to all sensor data (multi-level wildcard)
    subscriber.subscribe("sensors/#", lambda t, d: print(f"Sensor data: {t} -> {d}"))
    
    try:
        subscriber.start()
        print("MQTT subscriber running. Press Ctrl+C to stop.")
        
        # Keep running
        while True:
            time.sleep(1)
            
    except KeyboardInterrupt:
        print("\nStopping MQTT subscriber...")
        subscriber.stop()

