# AI Optimization Engine Examples

This directory contains examples of GRid AI's AI optimization engine for energy forecasting, dispatch optimization, and trading signal generation.

## Files

- **demand_forecast.py** - LSTM-based demand forecasting
  - 24-hour ahead predictions
  - Weather integration
  - Confidence intervals
  - Time-series pattern learning

- **optimization_agent.py** - Reinforcement learning optimization agent
  - Deep Q-Network (DQN) for dispatch decisions
  - Multi-objective optimization
  - Real-time decision making
  - Cost savings calculation

- **trading_signal_generator.py** - Trading signal generation
  - Combines forecasting + optimization
  - Arbitrage detection
  - Risk assessment
  - Profit calculation

## Prerequisites

```bash
pip install torch numpy pandas
```

## Architecture

### Demand Forecasting

The LSTM model learns patterns from historical data:
- Daily cycles (morning/evening peaks)
- Weekly patterns (weekday vs weekend)
- Seasonal trends
- Weather correlations

**Input Features:**
- Historical demand (normalized)
- Temperature, humidity
- Time features (hour, day, year - cyclic encoding)
- Lag features

**Output:**
- 24-hour ahead demand forecast
- Confidence intervals
- Accuracy metrics

### Optimization Agent

The RL agent learns optimal dispatch strategies:
- When to charge/discharge batteries
- When to buy/sell energy
- How to minimize costs

**State Space:**
- Current demand, battery SOC, solar generation
- Grid price, time of day
- Weather forecast

**Action Space:**
- Charge battery (various rates)
- Discharge battery (various rates)
- Buy/sell energy
- Hold/adjust

**Reward:**
- Cost savings (negative cost)
- Renewable utilization
- Grid stability

### Trading Signal Generator

Combines forecasting and optimization to generate actionable trading signals:
- Buy/sell recommendations
- Expected profit calculation
- Risk assessment
- Arbitrage detection

## Usage Examples

### Demand Forecasting

```python
from demand_forecast import LSTMDemandForecaster

model = LSTMDemandForecaster(input_size=10, hidden_size=64)
forecast = model.predict(historical_demand, weather_data)

for result in forecast:
    print(f"{result.timestamp}: {result.predicted_demand_kw:.2f} kW")
```

### Optimization Agent

```python
from optimization_agent import OptimizationAgent

agent = OptimizationAgent(state_size=12, action_size=10)
signal = agent.generate_trading_signal(state, market_price=0.12)
decisions = agent.optimize_dispatch(devices, forecast, market_price=0.12)
```

### Trading Signal Generator

```python
from trading_signal_generator import TradingSignalGenerator

generator = TradingSignalGenerator(forecaster, optimizer)
opportunities = generator.generate_opportunities(
    current_state,
    market_conditions,
    historical_demand
)
```

## Performance Targets

- **Forecast Accuracy:** ≥85% within 1-hour window
- **Cost Reduction:** 8%+ vs baseline
- **Inference Latency:** <500ms
- **Training Time:** <2 hours on GPU for 1 year of data

## Model Training

### Demand Forecasting

```python
from demand_forecast import train_model

trained_model = train_model(
    model,
    train_data,  # DataFrame with timestamp, demand_kw, temperature, humidity
    epochs=100,
    learning_rate=0.001
)
```

### Optimization Agent

The RL agent trains through interaction with the environment:
- Collects experiences (state, action, reward, next_state)
- Trains on batches from experience replay buffer
- Epsilon-greedy exploration strategy

## Integration with GRid AI

The AI engine integrates with:

1. **PLC Middleware** - Receives real-time device states
2. **Hedera Smart Contracts** - Executes trades based on signals
3. **REST API** - Provides HTTP interface for frontend

## Model Deployment

Models can be deployed:
- **Edge:** Raspberry Pi 4 for low-latency inference
- **Cloud:** AWS/GCP for batch processing and training
- **Hybrid:** Edge for real-time, cloud for complex optimization

## References

- [PyTorch Documentation](https://pytorch.org/docs/)
- [Deep Q-Learning](https://arxiv.org/abs/1312.5602)
- [LSTM for Time Series](https://arxiv.org/abs/1503.04069)

