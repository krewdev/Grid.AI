# GRid AI POC Startup Guide

## Prerequisites
1. **Python 3.9+**
2. **Node.js 16+**
3. **InfluxDB** (Optional, defaults to mock if not running)
4. **MQTT Broker** (Mosquitto) (Optional, simulator handles basic connection)

## 1. Install Dependencies
```bash
# Backend
python3 -m pip install -r requirements.txt

# Frontend
npm install
```

## 2. Start the Backend Services

Open a terminal for the Device Simulator (IoT Layer):
```bash
python3 examples/plc-middleware/device_simulator.py
```

Open a second terminal for the MQTT Subscriber (Data Ingestion):
```bash
python3 examples/plc-middleware/mqtt_subscriber.py
```

Open a third terminal for the Main API (AI + Hedera):
```bash
python3 examples/integration/rest_api.py
```
*The API will run on http://localhost:5000*

## 3. Start the Frontend Dashboard

Open a fourth terminal:
```bash
npm run dev
```
*Access the dashboard at http://localhost:5173*

## 4. Verify Functionality
1. **Dashboard**: You should see "System Operational" and live mock data for Solar/Demand.
2. **AI Signals**: Check the "AI Decisions" panel on the dashboard for "Buy/Sell" signals.
3. **Hedera Integration**: 
   - Trigger a trade via the API or wait for the agent (in full auto mode).
   - Logs in the API terminal will show: `Trade executed successfully: 0.0.12345@...`

## Configuration
- **Hedera**: Set `HEDERA_OPERATOR_ID` and `HEDERA_OPERATOR_KEY` in your environment variables to use the real Testnet.
- **InfluxDB**: Set `INFLUX_URL`, `INFLUX_TOKEN`, etc. to persist data.

