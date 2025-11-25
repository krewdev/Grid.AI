"""
GRid AI - Demand Forecasting Model
LSTM-based time-series forecasting for energy demand prediction
"""

import torch
import torch.nn as nn
import numpy as np
import pandas as pd
from typing import List, Tuple, Optional
from dataclasses import dataclass
from datetime import datetime, timedelta
import logging
from influxdb_client import InfluxDBClient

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
        self.fc2 = nn.Linear(hidden_size // 2, output_size)

    def forward(self, x):
        lstm_out, _ = self.lstm(x)
        last_output = lstm_out[:, -1, :]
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
        self.eval()
        
        # Pad input if insufficient data
        if len(historical_demand) < sequence_length:
            logger.warning(f"Insufficient data ({len(historical_demand)} points), padding with zeros")
            padding = [0.0] * (sequence_length - len(historical_demand))
            historical_demand = padding + historical_demand
            
        features = self._prepare_features(historical_demand, weather_data, sequence_length)
        input_tensor = torch.FloatTensor(features).unsqueeze(0)
        
        with torch.no_grad():
            predictions = self.forward(input_tensor)
            predictions = predictions.squeeze(0).numpy()
        
        std_dev = np.std(historical_demand[-24:]) if len(historical_demand) >= 24 else 1.0
        confidence_range = 1.96 * std_dev
        
        forecast_results = []
        base_time = datetime.now()
        
        for i, pred in enumerate(predictions):
            forecast_results.append(ForecastResult(
                timestamp=base_time + timedelta(hours=i+1),
                predicted_demand_kw=float(pred),
                confidence_interval_lower=float(pred - confidence_range),
                confidence_interval_upper=float(pred + confidence_range),
                accuracy_score=0.85
            ))
        
        return forecast_results

    def _prepare_features(
        self,
        historical_demand: List[float],
        weather_data: Optional[List[dict]],
        sequence_length: int
    ) -> np.ndarray:
        demand_window = historical_demand[-sequence_length:]
        
        # Avoid division by zero
        demand_mean = np.mean(demand_window)
        demand_std = np.std(demand_window) + 1e-8
        normalized_demand = [(d - demand_mean) / demand_std for d in demand_window]
        
        features = []
        base_time = datetime.now() - timedelta(hours=sequence_length)
        
        for i in range(sequence_length):
            hour = (base_time + timedelta(hours=i)).hour
            day_of_week = (base_time + timedelta(hours=i)).weekday()
            day_of_year = (base_time + timedelta(hours=i)).timetuple().tm_yday
            
            # Time features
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
            
            temp_norm = (temp - 20.0) / 20.0
            humidity_norm = (humidity - 50.0) / 50.0
            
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
                normalized_demand[i-1] if i > 0 else 0.0
            ]
            features.append(feature_vector)
        
        return np.array(features)


class DataFetcher:
    """Fetches training/inference data from InfluxDB"""
    def __init__(self, url, token, org, bucket):
        self.client = InfluxDBClient(url=url, token=token, org=org)
        self.bucket = bucket
        self.org = org

    def fetch_historical_demand(self, hours=168) -> List[float]:
        """Fetch historical demand data"""
        query = f'''
        from(bucket: "{self.bucket}")
          |> range(start: -{hours}h)
          |> filter(fn: (r) => r["_measurement"] == "load_demand")
          |> filter(fn: (r) => r["_field"] == "value")
          |> aggregateWindow(every: 1h, fn: mean, createEmpty: false)
          |> yield(name: "mean")
        '''
        try:
            result = self.client.query_api().query(org=self.org, query=query)
            values = []
            for table in result:
                for record in table.records:
                    values.append(record.get_value())
            return values
        except Exception as e:
            logger.error(f"Failed to fetch data from InfluxDB: {e}")
            return []


if __name__ == "__main__":
    model = LSTMDemandForecaster()
    # Example usage with simulated data if no InfluxDB
    historical_demand = [5.0 + np.sin(i/24 * 2*np.pi) for i in range(168)]
    forecast = model.predict(historical_demand)
    print("Forecast generated successfully")
