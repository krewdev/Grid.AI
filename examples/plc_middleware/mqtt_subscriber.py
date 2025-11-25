"""
GRid AI - MQTT Subscriber & Data Ingestion
Real-time sensor data ingestion for cloud-native devices
"""

import paho.mqtt.client as mqtt
import json
import logging
import time
import os
from typing import Dict, Callable, Optional
from dataclasses import dataclass
from datetime import datetime
from influxdb_client import InfluxDBClient, Point
from influxdb_client.client.write_api import SYNCHRONOUS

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
    additional_tags: Dict[str, str] = None

class DataIngestionService:
    """Handles writing data to InfluxDB"""
    def __init__(self, url="http://localhost:8086", token="my-token", org="my-org", bucket="energy_data"):
        self.client = InfluxDBClient(url=url, token=token, org=org)
        self.write_api = self.client.write_api(write_options=SYNCHRONOUS)
        self.bucket = bucket
        self.org = org
        logger.info(f"Initialized InfluxDB client for bucket: {bucket}")

    def write_reading(self, reading: SensorReading):
        try:
            point = Point(reading.sensor_type) \
                .tag("device_id", reading.device_id) \
                .field("value", reading.value) \
                .time(int(reading.timestamp * 1_000_000_000)) # Nanoseconds

            if reading.additional_tags:
                for k, v in reading.additional_tags.items():
                    point = point.tag(k, v)

            self.write_api.write(bucket=self.bucket, org=self.org, record=point)
            logger.debug(f"Written to InfluxDB: {reading.sensor_type} = {reading.value}")
        except Exception as e:
            logger.error(f"Failed to write to InfluxDB: {e}")

class MQTTSubscriber:
    """
    MQTT client for subscribing to sensor data
    """

    def __init__(
        self,
        broker_host: str,
        broker_port: int = 1883,
        client_id: Optional[str] = None,
        username: Optional[str] = None,
        password: Optional[str] = None,
        ingestion_service: Optional[DataIngestionService] = None
    ):
        self.broker_host = broker_host
        self.broker_port = broker_port
        self.client_id = client_id or f"grid_ai_sub_{int(time.time())}"
        self.username = username
        self.password = password
        self.ingestion_service = ingestion_service
        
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
            
            data = None
            try:
                data = json.loads(payload)
            except json.JSONDecodeError:
                data = payload

            # Find matching subscription
            callback = None
            for sub_topic, cb in self.subscriptions.items():
                if self._topic_matches(sub_topic, topic):
                    callback = cb
                    break
            
            if callback:
                callback(topic, data)
            
        except Exception as e:
            logger.error(f"Error processing MQTT message: {e}")

    def _on_disconnect(self, client, userdata, rc):
        self.connected = False
        logger.warning(f"Disconnected from MQTT broker (rc: {rc})")

    def _topic_matches(self, pattern: str, topic: str) -> bool:
        pattern_parts = pattern.split('/')
        topic_parts = topic.split('/')
        
        if len(pattern_parts) != len(topic_parts):
            if '#' in pattern:
                return True # Simplified wildcard check
            return False
        
        for p, t in zip(pattern_parts, topic_parts):
            if p == '#' or p == '+':
                continue
            if p != t:
                return False
        return True

    def connect(self):
        try:
            self.client.connect(self.broker_host, self.broker_port, 60)
            self.client.loop_start()
            time.sleep(1)
            return self.connected
        except Exception as e:
            logger.error(f"Failed to connect to MQTT broker: {e}")
            return False

    def subscribe(self, topic: str, callback: Callable):
        self.subscriptions[topic] = callback
        if self.connected:
            self.client.subscribe(topic)

    def start(self):
        if not self.connected:
            self.connect()

    def stop(self):
        self.client.loop_stop()
        self.client.disconnect()

# Data Handlers
def create_handler(ingestion_service: DataIngestionService):
    
    def handle_solar_power(topic: str, data: dict):
        # Topic: solar/{device_id}/power
        parts = topic.split('/')
        if len(parts) >= 2:
            device_id = parts[1]
            reading = SensorReading(
                device_id=device_id,
                sensor_type="solar_power",
                value=float(data.get("power_kw", 0.0)),
                unit="kW",
                timestamp=data.get("timestamp", time.time()),
                topic=topic
            )
            ingestion_service.write_reading(reading)

    def handle_battery_state(topic: str, data: dict):
        # Topic: battery/{device_id}/state
        parts = topic.split('/')
        if len(parts) >= 2:
            device_id = parts[1]
            # Write SOC
            reading_soc = SensorReading(
                device_id=device_id,
                sensor_type="battery_soc",
                value=float(data.get("soc_percent", 0.0)),
                unit="%",
                timestamp=data.get("timestamp", time.time()),
                topic=topic
            )
            ingestion_service.write_reading(reading_soc)
            
            # Write Power
            reading_power = SensorReading(
                device_id=device_id,
                sensor_type="battery_power",
                value=float(data.get("power_kw", 0.0)),
                unit="kW",
                timestamp=data.get("timestamp", time.time()),
                topic=topic
            )
            ingestion_service.write_reading(reading_power)

    def handle_load_demand(topic: str, data: dict):
        # Topic: load/{device_id}/demand
        parts = topic.split('/')
        if len(parts) >= 2:
            device_id = parts[1]
            reading = SensorReading(
                device_id=device_id,
                sensor_type="load_demand",
                value=float(data.get("demand_kw", 0.0)),
                unit="kW",
                timestamp=data.get("timestamp", time.time()),
                topic=topic
            )
            ingestion_service.write_reading(reading)

    return handle_solar_power, handle_battery_state, handle_load_demand

if __name__ == "__main__":
    # Configuration from Env or Defaults
    INFLUX_URL = os.getenv("INFLUX_URL", "http://localhost:8086")
    INFLUX_TOKEN = os.getenv("INFLUX_TOKEN", "my-token")
    INFLUX_ORG = os.getenv("INFLUX_ORG", "my-org")
    INFLUX_BUCKET = os.getenv("INFLUX_BUCKET", "energy_data")
    
    MQTT_HOST = os.getenv("MQTT_HOST", "localhost")
    
    ingestion = DataIngestionService(INFLUX_URL, INFLUX_TOKEN, INFLUX_ORG, INFLUX_BUCKET)
    subscriber = MQTTSubscriber(MQTT_HOST, ingestion_service=ingestion)
    
    handle_solar, handle_battery, handle_load = create_handler(ingestion)
    
    subscriber.subscribe("solar/+/power", handle_solar)
    subscriber.subscribe("battery/+/state", handle_battery)
    subscriber.subscribe("load/+/demand", handle_load)
    
    logger.info("Starting GRid AI MQTT Ingestion Service...")
    subscriber.start()
    
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        subscriber.stop()
