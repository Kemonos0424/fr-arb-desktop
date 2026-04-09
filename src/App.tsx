import { useState, useEffect, useCallback } from "react";
import { Setup } from "./pages/Setup";
import { Dashboard } from "./pages/Dashboard";
import { SignalPoller, FRSignal } from "./services/signal-poller";

interface Config {
  apiUrl: string;
  apiToken: string;
  autoEnabled: boolean;
  pollingIntervalMs: number;
}

export default function App() {
  const [config, setConfig] = useState<Config | null>(null);
  const [signals, setSignals] = useState<FRSignal[]>([]);
  const [plan, setPlan] = useState("free");
  const [error, setError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);

  // Load config from localStorage
  useEffect(() => {
    const saved = localStorage.getItem("fr_arb_config");
    if (saved) {
      try { setConfig(JSON.parse(saved)); } catch { /* ignore */ }
    }
  }, []);

  const saveConfig = (c: Config) => {
    setConfig(c);
    localStorage.setItem("fr_arb_config", JSON.stringify(c));
  };

  const handleSignals = useCallback((sigs: FRSignal[], p: string) => {
    setSignals(sigs);
    setPlan(p);
    setConnected(true);
    setError(null);
  }, []);

  const handleError = useCallback((err: string) => {
    setError(err);
    if (err.includes("invalid") || err.includes("expired")) {
      setConnected(false);
    }
  }, []);

  // Start/stop poller based on config
  useEffect(() => {
    if (!config?.apiUrl || !config?.apiToken) return;

    const poller = new SignalPoller({
      apiUrl: config.apiUrl,
      apiToken: config.apiToken,
      intervalMs: config.pollingIntervalMs || 30000,
      onSignals: handleSignals,
      onError: handleError,
    });

    poller.start();
    return () => poller.stop();
  }, [config?.apiUrl, config?.apiToken, config?.pollingIntervalMs, handleSignals, handleError]);

  if (!config) {
    return <Setup onSave={saveConfig} />;
  }

  return (
    <Dashboard
      signals={signals}
      plan={plan}
      connected={connected}
      error={error}
      config={config}
      onUpdateConfig={saveConfig}
      onDisconnect={() => { setConfig(null); localStorage.removeItem("fr_arb_config"); }}
    />
  );
}
