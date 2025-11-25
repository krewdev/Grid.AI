import { Connection, PublicKey, Transaction, SystemProgram } from '@solana/web3.js';

// Event Emitter for wallet events
type WalletEventType = 'connect' | 'disconnect';
type WalletListener = (publicKey: string) => void;

class SolanaService {
  private listeners: Record<WalletEventType, WalletListener[]> = {
    connect: [],
    disconnect: []
  };

  private getProvider() {
    if ('phantom' in window) {
      const anyWindow = window as any;
      const provider = anyWindow.phantom?.solana;

      if (provider?.isPhantom) {
        return provider;
      }
    }
    return null; // window.open('https://phantom.app/', '_blank');
  }

  public on(event: WalletEventType, listener: WalletListener) {
    this.listeners[event].push(listener);
    return () => {
      this.listeners[event] = this.listeners[event].filter(l => l !== listener);
    };
  }

  private emit(event: WalletEventType, publicKey: string) {
    this.listeners[event].forEach(l => l(publicKey));
  }

  public async connect(): Promise<string | null> {
    const provider = this.getProvider();
    if (!provider) {
        alert("Phantom Wallet not found! Please install it.");
        return null;
    }

    try {
      const resp = await provider.connect();
      const key = resp.publicKey.toString();
      this.emit('connect', key);
      return key;
    } catch (err) {
      console.error(err);
      return null;
    }
  }

  public async disconnect() {
    const provider = this.getProvider();
    if (provider) {
      try {
        await provider.disconnect();
        this.emit('disconnect', '');
      } catch (err) {
        console.error(err);
      }
    }
  }
}

export const solanaService = new SolanaService();

