"""
GRid AI - Hedera Integration Service
Handles interaction with Hedera Hashgraph for energy token settlement
"""

import os
import logging
from hedera import (
    Client,
    AccountId,
    PrivateKey,
    TransferTransaction,
    Hbar,
    TokenId
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

class HederaService:
    def __init__(self):
        # Load credentials from environment
        self.operator_id = AccountId.fromString(os.getenv("HEDERA_OPERATOR_ID", "0.0.12345"))
        self.operator_key = PrivateKey.fromString(os.getenv("HEDERA_OPERATOR_KEY", "302e0201..."))
        self.network = os.getenv("HEDERA_NETWORK", "testnet")
        
        # Initialize Client
        if self.network == "mainnet":
            self.client = Client.forMainnet()
        else:
            self.client = Client.forTestnet()
            
        self.client.setOperator(self.operator_id, self.operator_key)
        
        self.energy_token_id = TokenId.fromString(os.getenv("ENERGY_TOKEN_ID", "0.0.56789"))
        logger.info(f"Hedera Service Initialized for {self.network}")

    def execute_trade(self, buyer_id: str, seller_id: str, amount_kwh: int, price_per_kwh: float) -> str:
        """
        Execute an atomic swap: HBAR for Energy Tokens
        Returns: Transaction ID
        """
        try:
            buyer_account = AccountId.fromString(buyer_id)
            seller_account = AccountId.fromString(seller_id)
            
            total_cost_hbar = amount_kwh * price_per_kwh
            
            # Atomic Swap Transaction
            # 1. Buyer sends HBAR to Seller
            # 2. Seller sends Energy Tokens to Buyer
            # Note: In a real scenario, this requires multi-sig or approval from both parties.
            # For POC, we assume the operator (GRid AI) controls the keys or has allowance.
            
            # Simplified: Just logging the intent as we might not have valid keys for buyer/seller in this context
            logger.info(f"Preparing trade: {buyer_id} buys {amount_kwh} kWh from {seller_id} for {total_cost_hbar} HBAR")
            
            # Mocking the transaction execution for POC if keys are missing
            if os.getenv("MOCK_HEDERA", "true").lower() == "true":
                return f"0.0.12345@{1234567890}.000000001"

            transaction = TransferTransaction() \
                .addHbarTransfer(buyer_account, Hbar(-total_cost_hbar)) \
                .addHbarTransfer(seller_account, Hbar(total_cost_hbar)) \
                .addTokenTransfer(self.energy_token_id, seller_account, -amount_kwh) \
                .addTokenTransfer(self.energy_token_id, buyer_account, amount_kwh) \
                .freezeWith(self.client)

            # In a real app, we would collect signatures here
            # transaction.sign(buyer_key)
            # transaction.sign(seller_key)
            
            result = transaction.execute(self.client)
            receipt = result.getReceipt(self.client)
            
            logger.info(f"Trade executed successfully: {receipt.transactionId}")
            return str(receipt.transactionId)
            
        except Exception as e:
            logger.error(f"Hedera transaction failed: {e}")
            raise e

    def mint_energy_tokens(self, account_id: str, amount: int):
        """Mint new energy tokens for a producer"""
        # ... implementation ...
        pass

if __name__ == "__main__":
    # Test connection
    try:
        service = HederaService()
        print("Hedera Service connected successfully")
    except Exception as e:
        print(f"Connection failed: {e}")

