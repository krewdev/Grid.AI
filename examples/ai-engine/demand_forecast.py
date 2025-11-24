"""
GRid AI - Demand Forecasting Model
LSTM-based time-series forecasting for energy demand prediction

Features:
- 24-hour ahead demand forecasting
- Multi-step ahead predictions
- Weather integration
- Historical pattern learning
"""

import torch
import torch.nn as nn
import numpy as np
import pandas as pd
from typing import List, Tuple, Optional
from dataclasses import dataclass
from datetime import datetime, timedelta
import logging

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class ForecastResult:
    """Forecast prediction result"""
    timestamp: datetime
    predicted_demand_kw: float
    confidence_interval_lower: float
    confidence_interval_upper: float
    accuracy_score: float


class LSTMDemandForecaster(nn.Module):
    """
    LSTM neural network for energy demand forecasting
    
    Architecture:
    - Input: Historical demand + weather + time features
    - LSTM layers: 2 layers with dropout
    - Output: 24-hour ahead demand forecast
    
    Example:
        model = LSTMDemandForecaster(input_size=10, hidden_size=64)
        forecast = model.predict(historical_data, weather_data)
    """

    def __init__(
        self,
        input_size: int = 10,  # Features: demand, temp, humidity, hour, day_of_week, etc.
        hidden_size: int = 64,
        num_layers: int = 2,
        dropout: float = 0.2,
        output_size: int = 24  # 24-hour forecast
    ):
        super(LSTMDemandForecaster, self).__init__()
        
        self.hidden_size = hidden_size
        self.num_layers = num_layers
        
        # LSTM layers
        self.lstm = nn.LSTM(
            input_size,
            hidden_size,
            num_layers,
            batch_first=True,
            dropout=dropout if num_layers > 1 else 0
        )
        
        # Fully connected layers
        self.fc1 = nn.Linear(hidden_size, hidden_size // 2)
        self.fc2 = nn.Linear(hidden_size // 2, output_size)
        self.dropout = nn.Dropout(dropout)
        self.relu = nn.ReLU()

    def forward(self, x):
        """
        Forward pass through LSTM network
        
        Args:
            x: Input tensor of shape (batch_size, sequence_length, input_size)
            
        Returns:
            Output tensor of shape (batch_size, output_size)
        """
        # LSTM forward pass
        lstm_out, _ = self.lstm(x)
        
        # Take the last output from sequence
        last_output = lstm_out[:, -1, :]
        
        # Fully connected layers
        out = self.fc1(last_output)
        out = self.relu(out)
        out = self.dropout(out)
        out = self.fc2(out)
        
        return out

    def predict(
        self,
        historical_demand: List[float],
        weather_data: Optional[List[dict]] = None,
        sequence_length: int = 168  # 1 week of hourly data
    ) -> List[ForecastResult]:
        """
        Generate 24-hour ahead demand forecast
        
        Args:
            historical_demand: List of historical demand values (kW)
            weather_data: List of weather dicts with 'temp', 'humidity', etc.
            sequence_length: Number of historical points to use
            
        Returns:
            List of 24 forecast results (one per hour)
        """
        self.eval()
        
        # Prepare input features
        features = self._prepare_features(historical_demand, weather_data, sequence_length)
        
        # Convert to tensor
        input_tensor = torch.FloatTensor(features).unsqueeze(0)  # Add batch dimension
        
        # Generate forecast
        with torch.no_grad():
            predictions = self.forward(input_tensor)
            predictions = predictions.squeeze(0).numpy()
        
        # Calculate confidence intervals (simplified - would use proper uncertainty estimation)
        std_dev = np.std(historical_demand[-24:]) if len(historical_demand) >= 24 else 1.0
        confidence_range = 1.96 * std_dev  # 95% confidence interval
        
        # Create forecast results
        forecast_results = []
        base_time = datetime.now()
        
        for i, pred in enumerate(predictions):
            forecast_results.append(ForecastResult(
                timestamp=base_time + timedelta(hours=i+1),
                predicted_demand_kw=float(pred),
                confidence_interval_lower=float(pred - confidence_range),
                confidence_interval_upper=float(pred + confidence_range),
                accuracy_score=0.85  # Would calculate from validation set
            ))
        
        return forecast_results

    def _prepare_features(
        self,
        historical_demand: List[float],
        weather_data: Optional[List[dict]],
        sequence_length: int
    ) -> np.ndarray:
        """
        Prepare input features for LSTM
        
        Features include:
        - Historical demand (normalized)
        - Temperature
        - Humidity
        - Hour of day (sine/cosine encoding)
        - Day of week (sine/cosine encoding)
        - Day of year (sine/cosine encoding)
        """
        # Take last sequence_length points
        demand_window = historical_demand[-sequence_length:]
        
        # Normalize demand
        demand_mean = np.mean(demand_window)
        demand_std = np.std(demand_window) + 1e-8
        normalized_demand = [(d - demand_mean) / demand_std for d in demand_window]
        
        # Prepare feature matrix
        features = []
        base_time = datetime.now() - timedelta(hours=sequence_length)
        
        for i in range(sequence_length):
            hour = (base_time + timedelta(hours=i)).hour
            day_of_week = (base_time + timedelta(hours=i)).weekday()
            day_of_year = (base_time + timedelta(hours=i)).timetuple().tm_yday
            
            # Time features (cyclic encoding)
            hour_sin = np.sin(2 * np.pi * hour / 24)
            hour_cos = np.cos(2 * np.pi * hour / 24)
            day_sin = np.sin(2 * np.pi * day_of_week / 7)
            day_cos = np.cos(2 * np.pi * day_of_week / 7)
            year_sin = np.sin(2 * np.pi * day_of_year / 365)
            year_cos = np.cos(2 * np.pi * day_of_year / 365)
            
            # Weather features
            if weather_data and i < len(weather_data):
                temp = weather_data[i].get('temperature', 20.0)
                humidity = weather_data[i].get('humidity', 50.0)
            else:
                temp = 20.0
                humidity = 50.0
            
            # Normalize weather
            temp_norm = (temp - 20.0) / 20.0  # Normalize around 20°C
            humidity_norm = (humidity - 50.0) / 50.0  # Normalize around 50%
            
            # Feature vector: [demand, temp, humidity, hour_sin, hour_cos, day_sin, day_cos, year_sin, year_cos, lag_1]
            feature_vector = [
                normalized_demand[i],
                temp_norm,
                humidity_norm,
                hour_sin,
                hour_cos,
                day_sin,
                day_cos,
                year_sin,
                year_cos,
                normalized_demand[i-1] if i > 0 else 0.0  # Lag feature
            ]
            
            features.append(feature_vector)
        
        return np.array(features)


def train_model(
    model: LSTMDemandForecaster,
    train_data: pd.DataFrame,
    epochs: int = 100,
    learning_rate: float = 0.001,
    batch_size: int = 32
) -> LSTMDemandForecaster:
    """
    Train the LSTM demand forecasting model
    
    Args:
        model: Untrained or partially trained model
        train_data: DataFrame with columns: 'timestamp', 'demand_kw', 'temperature', 'humidity'
        epochs: Number of training epochs
        learning_rate: Learning rate for optimizer
        batch_size: Batch size for training
        
    Returns:
        Trained model
    """
    model.train()
    criterion = nn.MSELoss()
    optimizer = torch.optim.Adam(model.parameters(), lr=learning_rate)
    
    # Prepare training data
    sequences = []
    targets = []
    
    sequence_length = 168  # 1 week
    forecast_horizon = 24  # 24 hours ahead
    
    for i in range(len(train_data) - sequence_length - forecast_horizon):
        # Input sequence
        seq = train_data.iloc[i:i+sequence_length]
        # Target (24 hours ahead)
        target = train_data.iloc[i+sequence_length:i+sequence_length+forecast_horizon]['demand_kw'].values
        
        # Prepare features
        historical_demand = seq['demand_kw'].tolist()
        weather_data = [
            {'temperature': row['temperature'], 'humidity': row['humidity']}
            for _, row in seq.iterrows()
        ]
        
        forecaster = LSTMDemandForecaster()
        features = forecaster._prepare_features(historical_demand, weather_data, sequence_length)
        
        sequences.append(features)
        targets.append(target)
    
    # Convert to tensors
    X = torch.FloatTensor(sequences)
    y = torch.FloatTensor(targets)
    
    # Training loop
    for epoch in range(epochs):
        total_loss = 0
        num_batches = 0
        
        for i in range(0, len(X), batch_size):
            batch_X = X[i:i+batch_size]
            batch_y = y[i:i+batch_size]
            
            # Forward pass
            optimizer.zero_grad()
            predictions = model(batch_X)
            loss = criterion(predictions, batch_y)
            
            # Backward pass
            loss.backward()
            optimizer.step()
            
            total_loss += loss.item()
            num_batches += 1
        
        avg_loss = total_loss / num_batches if num_batches > 0 else 0
        if (epoch + 1) % 10 == 0:
            logger.info(f"Epoch {epoch+1}/{epochs}, Loss: {avg_loss:.4f}")
    
    return model


# Example usage
if __name__ == "__main__":
    # Initialize model
    model = LSTMDemandForecaster(input_size=10, hidden_size=64, num_layers=2)
    
    # Example historical data (1 month of hourly data)
    historical_demand = [5.0 + np.sin(i/24 * 2*np.pi) * 2 + np.random.normal(0, 0.5) 
                        for i in range(720)]  # 30 days * 24 hours
    
    # Example weather data
    weather_data = [
        {'temperature': 20 + np.sin(i/24 * 2*np.pi) * 5, 'humidity': 50 + np.random.normal(0, 10)}
        for i in range(168)
    ]
    
    # Generate forecast
    forecast = model.predict(historical_demand, weather_data)
    
    print("24-Hour Demand Forecast:")
    for result in forecast:
        print(f"{result.timestamp}: {result.predicted_demand_kw:.2f} kW "
              f"(95% CI: {result.confidence_interval_lower:.2f} - {result.confidence_interval_upper:.2f})")

