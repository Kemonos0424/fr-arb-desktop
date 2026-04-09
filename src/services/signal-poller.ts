/**
 * Signal Poller — polls the FR Arb SaaS signal API at configured intervals.
 * Stops working if API token is invalid/expired (subscription gating).
 */

export interface FRSignal {
  id: string;
  type: string; // p2_cross_exchange, p3_single_leg
  base: string;
  direction: string;
  exchanges: string[];
  fr_diff: number;
  net_income: number;
  hold_settles: number;
  estimated_apy: number;
  next_funding_secs: number | null;
}

export interface SignalResponse {
  timestamp: string;
  signals: FRSignal[];
  summary: {
    total_signals: number;
    p2_count: number;
    p3_count: number;
    scan_time: string | null;
  };
  plan: string;
}

export type SignalCallback = (signals: FRSignal[], plan: string) => void;
export type ErrorCallback = (error: string) => void;

export class SignalPoller {
  private apiUrl: string;
  private apiToken: string;
  private intervalMs: number;
  private timer: ReturnType<typeof setInterval> | null = null;
  private onSignals: SignalCallback;
  private onError: ErrorCallback;
  private consecutiveErrors = 0;
  private paused = false;

  constructor(opts: {
    apiUrl: string;
    apiToken: string;
    intervalMs?: number;
    onSignals: SignalCallback;
    onError: ErrorCallback;
  }) {
    this.apiUrl = opts.apiUrl;
    this.apiToken = opts.apiToken;
    this.intervalMs = opts.intervalMs || 30_000;
    this.onSignals = opts.onSignals;
    this.onError = opts.onError;
  }

  start() {
    this.stop();
    this.poll(); // immediate first poll
    this.timer = setInterval(() => {
      if (!this.paused) this.poll();
    }, this.intervalMs);
  }

  stop() {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  setPaused(paused: boolean) {
    this.paused = paused;
  }

  updateConfig(opts: { apiUrl?: string; apiToken?: string; intervalMs?: number }) {
    if (opts.apiUrl) this.apiUrl = opts.apiUrl;
    if (opts.apiToken) this.apiToken = opts.apiToken;
    if (opts.intervalMs) {
      this.intervalMs = opts.intervalMs;
      if (this.timer) {
        this.stop();
        this.start();
      }
    }
  }

  private async poll() {
    try {
      const res = await fetch(`${this.apiUrl}/api/signals/fr?limit=100`, {
        headers: { Authorization: `Bearer ${this.apiToken}` },
      });

      if (res.status === 401) {
        this.onError("API token invalid or expired. Please check your subscription.");
        this.stop();
        return;
      }

      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${await res.text()}`);
      }

      const data: SignalResponse = await res.json();
      this.consecutiveErrors = 0;
      this.onSignals(data.signals, data.plan);
    } catch (err) {
      this.consecutiveErrors++;
      const msg = err instanceof Error ? err.message : String(err);
      this.onError(`Signal fetch failed (${this.consecutiveErrors}x): ${msg}`);

      // Stop after 10 consecutive errors
      if (this.consecutiveErrors >= 10) {
        this.onError("Too many consecutive errors. Polling stopped.");
        this.stop();
      }
    }
  }
}
