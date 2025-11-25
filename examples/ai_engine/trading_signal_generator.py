"""
GRid AI - Trading Signal Generator
Generates buy/sell signals for energy trading based on AI predictions

Features:
- Real-time signal generation
- Price prediction
- Arbitrage opportunity detection
- Risk assessment
"""

from typing import Dict, List, Optional
from dataclasses import dataclass
from datetime import datetime
import numpy as np
import logging

from examples.ai_engine.demand_forecast import LSTMDemandForecaster, ForecastResult
from examples.ai_engine.optimization_agent import OptimizationAgent, TradingSignal

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@dataclass
class MarketConditions:
    """Current market conditions"""
    current_price: float  # $/kWh
    price_trend: str  # "rising", "falling", "stable"
    volatility: float  # Price volatility (standard deviation)
    volume_24h: float  # Trading volume in last 24h
    timestamp: float


@dataclass
class TradingOpportunity:
    """Identified trading opportunity"""
    signal: TradingSignal
    expected_profit: float
    risk_level: str  # "low", "medium", "high"
    time_window: float  # Hours until opportunity expires
    market_conditions: MarketConditions


class TradingSignalGenerator:
    """
    Generates trading signals by combining:
    - Demand forecasting
    - Optimization agent decisions
    - Market analysis
    - Risk assessment
    
    Example:
        generator = TradingSignalGenerator(forecaster, agent)
        opportunities = generator.generate_opportunities(current_state, market)
    """

    def __init__(
        self,
        forecaster: LSTMDemandForecaster,
        optimizer: OptimizationAgent,
        min_profit_threshold: float = 0.01  # Minimum $0.01 profit per trade
    ):
        self.forecaster = forecaster
        self.optimizer = optimizer
        self.min_profit_threshold = min_profit_threshold

    def generate_opportunities(
        self,
        current_state: Dict,
        market_conditions: MarketConditions,
        historical_demand: List[float],
        weather_data: Optional[List[dict]] = None
    ) -> List[TradingOpportunity]:
        """
        Generate trading opportunities based on current state and forecasts
        
        Args:
            current_state: Current system state
            market_conditions: Current market conditions
            historical_demand: Historical demand data for forecasting
            weather_data: Weather forecast data
            
        Returns:
            List of trading opportunities
        """
        opportunities = []
        
        # Generate demand forecast
        forecast = self.forecaster.predict(historical_demand, weather_data)
        
        # Generate trading signal from optimizer
        signal = self.optimizer.generate_trading_signal(
            current_state,
            market_conditions.current_price
        )
        
        # Calculate expected profit
        expected_profit = self._calculate_expected_profit(
            signal,
            forecast,
            market_conditions
        )
        
        # Assess risk
        risk_level = self._assess_risk(signal, forecast, market_conditions)
        
        # Filter by minimum profit threshold
        if expected_profit >= self.min_profit_threshold:
            opportunity = TradingOpportunity(
                signal=signal,
                expected_profit=expected_profit,
                risk_level=risk_level,
                time_window=24.0,  # 24-hour window
                market_conditions=market_conditions
            )
            opportunities.append(opportunity)
        
        return opportunities

    def _calculate_expected_profit(
        self,
        signal: TradingSignal,
        forecast: List[ForecastResult],
        market: MarketConditions
    ) -> float:
        """
        Calculate expected profit from trading signal
        
        Args:
            signal: Trading signal
            forecast: Demand forecast
            market: Market conditions
            
        Returns:
            Expected profit in USD
        """
        if signal.action == "hold":
            return 0.0
        
        # Calculate price difference
        # If buying: expect price to rise
        # If selling: expect price to fall or current price is good
        
        if signal.action == "buy":
            # Expected profit = (future_price - current_price) * amount
            # Use forecast to estimate future price
            avg_forecast_demand = np.mean([f.predicted_demand_kw for f in forecast])
            
            # Simplified price model: higher demand = higher price
            # In production, would use more sophisticated price forecasting
            price_elasticity = 0.1  # $0.10 per kW demand increase
            current_demand = forecast[0].predicted_demand_kw if forecast else 0.0
            demand_change = avg_forecast_demand - current_demand
            expected_price_change = demand_change * price_elasticity
            
            future_price = market.current_price + expected_price_change
            expected_profit = (future_price - market.current_price) * signal.amount_kwh
            
        else:  # sell
            # Selling at current price, expect to buy back cheaper later
            # Or current price is above average
            avg_price = market.current_price  # Simplified
            expected_profit = (market.current_price - avg_price * 0.95) * signal.amount_kwh
        
        # Subtract transaction costs
        transaction_cost = 0.0001  # Hedera transaction fee
        commission = signal.amount_kwh * signal.price_per_kwh * 0.005  # 0.5% commission
        net_profit = expected_profit - transaction_cost - commission
        
        return max(0.0, net_profit)

    def _assess_risk(
        self,
        signal: TradingSignal,
        forecast: List[ForecastResult],
        market: MarketConditions
    ) -> str:
        """
        Assess risk level of trading signal
        
        Returns:
            "low", "medium", or "high"
        """
        risk_score = 0.0
        
        # Confidence-based risk
        if signal.confidence < 0.5:
            risk_score += 0.4
        elif signal.confidence < 0.7:
            risk_score += 0.2
        
        # Market volatility risk
        if market.volatility > 0.1:  # High volatility
            risk_score += 0.3
        elif market.volatility > 0.05:
            risk_score += 0.15
        
        # Forecast uncertainty risk
        if forecast:
            avg_confidence_range = np.mean([
                f.confidence_interval_upper - f.confidence_interval_lower
                for f in forecast
            ])
            if avg_confidence_range > 5.0:  # High uncertainty
                risk_score += 0.3
        
        # Amount-based risk
        if signal.amount_kwh > 50:
            risk_score += 0.1
        
        # Determine risk level
        if risk_score < 0.3:
            return "low"
        elif risk_score < 0.6:
            return "medium"
        else:
            return "high"

    def generate_arbitrage_opportunities(
        self,
        prices: Dict[str, float],  # {location: price}
        transmission_costs: Dict[str, float]  # {route: cost}
    ) -> List[TradingOpportunity]:
        """
        Detect arbitrage opportunities across different locations
        
        Args:
            prices: Prices at different locations
            transmission_costs: Costs to transfer energy between locations
            
        Returns:
            List of arbitrage opportunities
        """
        opportunities = []
        
        locations = list(prices.keys())
        
        for i, loc1 in enumerate(locations):
            for loc2 in locations[i+1:]:
                price_diff = abs(prices[loc1] - prices[loc2])
                route_key = f"{loc1}-{loc2}"
                transmission_cost = transmission_costs.get(route_key, 0.0)
                
                if price_diff > transmission_cost + self.min_profit_threshold:
                    # Arbitrage opportunity found
                    buy_location = loc1 if prices[loc1] < prices[loc2] else loc2
                    sell_location = loc2 if buy_location == loc1 else loc1
                    
                    profit = price_diff - transmission_cost
                    amount = 50.0  # Default arbitrage amount
                    
                    signal = TradingSignal(
                        action="buy" if buy_location == loc1 else "sell",
                        amount_kwh=amount,
                        price_per_kwh=prices[buy_location],
                        confidence=0.8,  # High confidence for clear arbitrage
                        reasoning=f"Arbitrage: Buy at {buy_location} (${prices[buy_location]:.4f}), "
                                 f"sell at {sell_location} (${prices[sell_location]:.4f})",
                        timestamp=datetime.now().timestamp()
                    )
                    
                    market = MarketConditions(
                        current_price=prices[buy_location],
                        price_trend="stable",
                        volatility=0.0,
                        volume_24h=0.0,
                        timestamp=datetime.now().timestamp()
                    )
                    
                    opportunity = TradingOpportunity(
                        signal=signal,
                        expected_profit=profit * amount,
                        risk_level="low",  # Arbitrage is low risk
                        time_window=1.0,  # Short window
                        market_conditions=market
                    )
                    
                    opportunities.append(opportunity)
        
        return opportunities


# Example usage
if __name__ == "__main__":
    # Initialize components
    forecaster = LSTMDemandForecaster()
    optimizer = OptimizationAgent()
    generator = TradingSignalGenerator(forecaster, optimizer)
    
    # Example state
    current_state = {
        'demand': 15.0,
        'battery_soc': 75.0,
        'solar_generation': 10.0,
        'grid_price': 0.12,
        'timestamp': datetime.now().timestamp()
    }
    
    # Market conditions
    market = MarketConditions(
        current_price=0.12,
        price_trend="rising",
        volatility=0.02,
        volume_24h=1000.0,
        timestamp=datetime.now().timestamp()
    )
    
    # Historical demand (1 month)
    historical_demand = [5.0 + np.sin(i/24 * 2*np.pi) * 2 for i in range(720)]
    
    # Generate opportunities
    opportunities = generator.generate_opportunities(
        current_state,
        market,
        historical_demand
    )
    
    print(f"Found {len(opportunities)} trading opportunities:")
    for opp in opportunities:
        print(f"\n{opp.signal.action.upper()} {opp.signal.amount_kwh} kWh")
        print(f"  Expected Profit: ${opp.expected_profit:.2f}")
        print(f"  Risk Level: {opp.risk_level}")
        print(f"  Reasoning: {opp.signal.reasoning}")

