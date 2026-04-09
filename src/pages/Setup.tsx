import { useState } from "react";

interface SetupProps {
  onSave: (config: { apiUrl: string; apiToken: string; autoEnabled: boolean; pollingIntervalMs: number }) => void;
}

export function Setup({ onSave }: SetupProps) {
  const [apiUrl, setApiUrl] = useState("https://your-backend.com");
  const [apiToken, setApiToken] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<string | null>(null);

  const testConnection = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      const res = await fetch(`${apiUrl}/api/signals/fr?limit=1`, {
        headers: { Authorization: `Bearer ${apiToken}` },
      });
      if (res.ok) {
        const data = await res.json();
        setTestResult(`Connected! Plan: ${data.plan}, ${data.summary.total_signals} signals available`);
      } else if (res.status === 401) {
        setTestResult("Error: Invalid or expired API token");
      } else {
        setTestResult(`Error: HTTP ${res.status}`);
      }
    } catch (e) {
      setTestResult(`Error: Could not connect to ${apiUrl}`);
    }
    setTesting(false);
  };

  return (
    <div className="min-h-screen bg-gray-950 text-gray-100 flex items-center justify-center p-4">
      <div className="w-full max-w-lg space-y-6">
        <div className="text-center">
          <h1 className="text-3xl font-bold mb-2">FR Arbitrage Desktop</h1>
          <p className="text-gray-400 text-sm">Signal-driven auto trading client</p>
        </div>

        <div className="bg-gray-900 rounded-2xl p-6 border border-gray-800 space-y-4">
          <h2 className="font-semibold text-lg">Setup</h2>
          <p className="text-xs text-gray-500">
            FR Arb SaaS のSettingsページでAPIトークンを生成し、ここに貼り付けてください。
          </p>

          <div>
            <label className="block text-xs text-gray-400 mb-1">API Server URL</label>
            <input type="text" value={apiUrl} onChange={e => setApiUrl(e.target.value)}
              className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-500" />
          </div>

          <div>
            <label className="block text-xs text-gray-400 mb-1">API Token</label>
            <input type="password" value={apiToken} onChange={e => setApiToken(e.target.value)}
              placeholder="fra_xxxxxxxxxx..."
              className="w-full px-3 py-2.5 bg-gray-800 border border-gray-700 rounded-lg text-sm font-mono focus:outline-none focus:border-blue-500" />
          </div>

          <button onClick={testConnection} disabled={testing || !apiToken}
            className="w-full py-2 bg-gray-700 hover:bg-gray-600 disabled:opacity-50 rounded-lg text-sm transition">
            {testing ? "Testing..." : "Test Connection"}
          </button>

          {testResult && (
            <div className={`p-3 rounded-lg text-sm ${testResult.startsWith("Connected") ? "bg-green-900/30 text-green-400" : "bg-red-900/30 text-red-400"}`}>
              {testResult}
            </div>
          )}

          <button
            onClick={() => onSave({ apiUrl, apiToken, autoEnabled: false, pollingIntervalMs: 30000 })}
            disabled={!apiToken}
            className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg font-medium text-sm transition"
          >
            Connect & Start
          </button>
        </div>
      </div>
    </div>
  );
}
