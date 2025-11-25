"""
GRid AI - Device Simulator
Generates realistic home energy patterns for testing
"""

import time
import json
import random
import math
import logging
import paho.mqtt.client as mqtt
from datetime import datetime

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class DeviceSimulator:
    def __init__(self, broker_host="localhost", broker_port=1883):
        self.client = mqtt.Client(client_id=f"simulator_{int(time.time())}")
        self.broker_host = broker_host
        self.broker_port = broker_port
        self.devices = [
            "solar_001", "solar_002",
            "battery_001", "battery_002",
            "home_load_001"
        ]
        
    def connect(self):
        try:
            self.client.connect(self.broker_host, self.broker_port)
            self.client.loop_start()
            logger.info("Simulator connected to MQTT broker")
        except Exception as e:
            logger.error(f"Failed to connect to broker: {e}")

    def generate_solar_power(self, hour: float) -> float:
        """Generate solar output based on time of day (Gaussian-ish)"""
        if 6 <= hour <= 18:
            # Peak at noon (12), variance based on random cloud cover
            peak = 5.0  # 5kW system
            # Bell curve centered at 12
            base = peak * math.exp(-((hour - 12) ** 2) / 8)
            noise = random.uniform(-0.5, 0.5)
            return max(0.0, base + noise)
        return 0.0

    def generate_load(self, hour: float) -> float:
        """Generate home consumption load"""
        # Morning peak (7-9am), Evening peak (6-9pm)
        base_load = 0.5 # Fridge, standby
        
        morning_peak = 2.0 * math.exp(-((hour - 8) ** 2) / 2)
        evening_peak = 3.0 * math.exp(-((hour - 19) ** 2) / 4)
        
        noise = random.uniform(-0.2, 0.2)
        return max(0.1, base_load + morning_peak + evening_peak + noise)

    def run(self):
        self.connect()
        
        try:
            while True:
                current_time = datetime.now()
                hour = current_time.hour + current_time.minute / 60.0
                
                for device in self.devices:
                    data = {}
                    topic = ""
                    
                    if "solar" in device:
                        power = self.generate_solar_power(hour)
                        data = {
                            "power_kw": round(power, 3),
                            "status": "generating" if power > 0 else "standby",
                            "voltage": 240.0 + random.uniform(-2, 2)
                        }
                        topic = f"solar/{device}/power"
                        
                    elif "battery" in device:
                        # Simplified battery logic
                        soc = 50.0 + 30.0 * math.sin(hour / 24 * 2 * math.pi)
                        data = {
                            "soc_percent": round(soc, 1),
                            "power_kw": random.uniform(-2.0, 2.0), # Charging/Discharging
                            "status": "active"
                        }
                        topic = f"battery/{device}/state"
                        
                    elif "load" in device:
                        load = self.generate_load(hour)
                        data = {
                            "demand_kw": round(load, 3),
                            "voltage": 120.0 + random.uniform(-1, 1)
                        }
                        topic = f"load/{device}/demand"

                    if topic:
                        data["timestamp"] = time.time()
                        self.client.publish(topic, json.dumps(data))
                        logger.debug(f"Published to {topic}: {data}")
                
                logger.info(f"Published update for {len(self.devices)} devices at {current_time.strftime('%H:%M:%S')}")
                time.sleep(5) # Update every 5 seconds
                
        except KeyboardInterrupt:
            logger.info("Stopping simulator...")
            self.client.loop_stop()
            self.client.disconnect()

if __name__ == "__main__":
    sim = DeviceSimulator()
    sim.run()

