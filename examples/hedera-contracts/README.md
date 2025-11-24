# Hedera Smart Contract Examples

This directory contains examples of GRid AI's Hedera smart contracts for energy tokenization and P2P trading.

## Files

- **EnergyToken.ts** - Hedera Token Service (HTS) implementation for energy tokens
  - ERC-3643 compliant tokenization
  - 1 token = 1 kWh of energy
  - Permissioned minting/burning
  - Transfer and association functions

- **EnergyMarketplace.ts** - P2P energy trading platform
  - Create and manage energy listings
  - Automated settlement with HBAR
  - Commission tracking (0.5% to GRid AI)
  - Order matching and escrow

## Prerequisites

```bash
npm install @hashgraph/sdk
```

## Setup

1. Get Hedera testnet credentials from [portal.hedera.com](https://portal.hedera.com)
2. Set up operator account with HBAR for transactions
3. Configure environment variables:

```typescript
const operatorId = AccountId.fromString(process.env.OPERATOR_ID!);
const operatorKey = PrivateKey.fromString(process.env.OPERATOR_KEY!);
const client = Client.forTestnet().setOperator(operatorId, operatorKey);
```

## Usage

See inline comments in each file for detailed usage examples.

## Key Features

### Energy Token (HTS)

- **Fungible tokens** representing kWh of energy
- **ERC-3643 compliance** for regulated markets
- **Permissioned operations** (KYC required)
- **Precise decimals** (0.001 kWh precision)

### Trading Platform

- **Automated settlement** (<3 seconds finality)
- **Sub-cent fees** (<$0.0001 per transaction)
- **Escrow system** for secure trading
- **Commission structure** (0.5% to platform)

## Integration with GRid AI System

These contracts integrate with:

1. **PLC Middleware** - Triggers token minting when energy is generated
2. **AI Optimization Engine** - Generates trading signals that execute on-chain
3. **REST API** - Provides interface for frontend and backend services

## Security Considerations

- All contracts use Hedera's native security features
- KYC keys required for ERC-3643 compliance
- Freeze and wipe keys for regulatory compliance
- External security audit required before mainnet (M3 milestone)

## Cost Analysis

- **Token creation:** ~$1 (one-time)
- **Token transfer:** <$0.0001
- **Trade settlement:** <$0.0001
- **Total per trade:** <$0.001 (including commission)

## References

- [Hedera Token Service Documentation](https://docs.hedera.com/hedera/sdks-and-apis/sdks/tokens)
- [ERC-3643 Standard](https://erc3643.org/)
- [Hedera SDK Reference](https://docs.hedera.com/hedera/sdks-and-apis/sdks)

