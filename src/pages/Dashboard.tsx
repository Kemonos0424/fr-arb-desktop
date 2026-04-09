import { FRSignal } from "../services/signal-poller";

interface DashboardProps {
  signals: FRSignal[];
  plan: string;
  connected: boolean;
  error: string | null;
  config: { apiUrl: string; apiToken: string; autoEnabled: boolean; pollingIntervalMs: number };
  onUpdateConfig: (c: DashboardProps["config"]) => void;
  onDisconnect: () => void;
}

export function Dashboard({ signals, plan, connected, error, config, onUpdateConfig, onDisconnect }: DashboardProps) {
  return (
    <div className="min-h-screen bg-gray-950 text-gray-100">
      {/* Header */}
      <nav className="border-b border-gray-800 bg-gray-900/50 px-6 h-12 flex items-center justify-between">
        <span className="font-bold text-blue-400">FR Arbitrage Desktop</span>
        <div className="flex items-center gap-4 text-sm">
          <span className={`flex items-center gap-1.5 ${connected ? "text-green-400" : "text-red-400"}`}>
            <span className={`w-2 h-2 rounded-full ${connected ? "bg-green-400" : "bg-red-400"}`} />
            {connected ? "Connected" : "Disconnected"}
          </span>
          <span className={`px-2 py-0.5 rounded text-xs ${plan === "pro" ? "bg-blue-900/50 text-blue-300" : "bg-gray-700 text-gray-400"}`}>
            {plan.toUpperCase()}
          </span>
          <button onClick={onDisconnect} className="text-gray-500 hover:text-red-400 text-xs">
            Disconnect
          </button>
        </div>
      </nav>

      <div className="max-w-5xl mx-auto p-6 space-y-6">
        {/* Error */}
        {error && (
          <div className="p-3 bg-red-900/20 border border-red-800/50 rounded-lg text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Stats */}
        <div className="grid grid-cols-3 gap-4">
          <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
            <div className="text-xs text-gray-500 uppercase">Signals</div>
            <div className="text-2xl font-bold mt-1">{signals.length}</div>
          </div>
          <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
            <div className="text-xs text-gray-500 uppercase">Auto Trading</div>
            <div className="mt-1">
              <button
                onClick={() => onUpdateConfig({ ...config, autoEnabled: !config.autoEnabled })}
                className={`px-3 py-1 rounded text-sm font-medium ${config.autoEnabled ? "bg-green-600 text-white" : "bg-gray-700 text-gray-400"}`}
              >
                {config.autoEnabled ? "ON" : "OFF"}
              </button>
            </div>
          </div>
          <div className="bg-gray-900 rounded-xl p-4 border border-gray-800">
            <div className="text-xs text-gray-500 uppercase">Polling</div>
            <div className="text-lg font-mono mt-1">{config.pollingIntervalMs / 1000}s</div>
          </div>
        </div>

        {/* Signals */}
        <div>
          <h2 className="text-lg font-semibold mb-3">Live Signals</h2>
          {signals.length === 0 ? (
            <div className="bg-gray-900 rounded-xl p-8 border border-gray-800 text-center text-gray-500">
              {connected ? "No signals available. Waiting for next scan..." : "Not connected to signal server."}
            </div>
          ) : (
            <div className="space-y-2">
              {signals.map((s) => (
                <div key={s.id} className="bg-gray-900 rounded-xl p-4 border border-gray-800 flex justify-between items-center">
                  <div className="flex items-center gap-3">
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                      s.type.includes("p2") ? "bg-blue-900/50 text-blue-300" : "bg-purple-900/50 text-purple-300"
                    }`}>
                      {s.type.includes("p2") ? "P2" : "P3"}
                    </span>
                    <span className="font-bold">{s.base}</span>
                    <span className="text-gray-400 text-sm">{s.direction}</span>
                  </div>
                  <div className="text-right">
                    <div className="text-green-400 font-mono text-sm">{s.fr_diff}% ({s.estimated_apy}% APY)</div>
                    <div className="text-gray-500 text-xs">
                      Est. ${s.net_income} / {s.hold_settles}x settle
                      {s.next_funding_secs != null && ` / ${Math.floor(s.next_funding_secs / 60)}min`}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
