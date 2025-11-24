import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';

// Error boundary for development
window.addEventListener('error', (event) => {
  console.error('Global error:', event.error);
  const rootEl = document.getElementById('root');
  if (rootEl && event.error) {
    rootEl.innerHTML = `
      <div style="padding: 20px; color: white; font-family: monospace; background: #0b0f19; min-height: 100vh;">
        <h1 style="color: #ef4444;">Error Loading App</h1>
        <pre style="background: #111827; padding: 16px; border-radius: 8px; overflow: auto;">${event.error.message}\n\n${event.error.stack || ''}</pre>
        <button onclick="window.location.reload()" style="margin-top: 16px; padding: 8px 16px; background: #6366f1; color: white; border: none; border-radius: 4px; cursor: pointer;">Reload</button>
      </div>
    `;
  }
});

window.addEventListener('unhandledrejection', (event) => {
  console.error('Unhandled promise rejection:', event.reason);
});

console.log('Starting app initialization...');

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

console.log('Root element found, creating React root...');

try {
  const root = ReactDOM.createRoot(rootElement);
  console.log('React root created, rendering App...');
  root.render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
  console.log('App rendered successfully!');
} catch (error) {
  console.error('Failed to render app:', error);
  rootElement.innerHTML = `
    <div style="padding: 20px; color: white; font-family: monospace; background: #0b0f19; min-height: 100vh;">
      <h1 style="color: #ef4444;">Error Loading App</h1>
      <pre style="background: #111827; padding: 16px; border-radius: 8px; overflow: auto;">${error instanceof Error ? error.message : String(error)}</pre>
      <pre style="background: #111827; padding: 16px; border-radius: 8px; overflow: auto; margin-top: 8px;">${error instanceof Error ? error.stack : ''}</pre>
      <button onclick="window.location.reload()" style="margin-top: 16px; padding: 8px 16px; background: #6366f1; color: white; border: none; border-radius: 4px; cursor: pointer;">Reload Page</button>
    </div>
  `;
}