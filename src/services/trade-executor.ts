/**
 * Trade Executor — receives signals from poller and executes trades via exchange APIs.
 * All API keys are stored locally on the user's machine.
 */
import { FRSignal } from "./signal-poller";
import { ExchangeSDK, OrderResult } from "./exchange-sdk";

export interface Position {
  id: string;
  signal_id: string;
  base: string;
  type: string;
  legs: {
    exchange: string;
    side: "LONG" | "SHORT";
    order_id?: string;
  }[];
  amount_usd: number;
  leverage: number;
  fr_diff: number;
  hold_settles: number;
  settles_received: number;
  opened_at: string;
  status: "open" | "closed" | "error";
  close_reason?: string;
}

export class TradeExecutor {
  private exchanges: Map<string, ExchangeSDK> = new Map();
  private positions: Position[] = [];
  private maxPositions: number;
  private amountPerTrade: number;
  private leverage: number;
  private autoEnabled: boolean;

  constructor(opts: {
    maxPositions?: number;
    amountPerTrade?: number;
    leverage?: number;
    autoEnabled?: boolean;
  }) {
    this.maxPositions = opts.maxPositions || 4;
    this.amountPerTrade = opts.amountPerTrade || 250;
    this.leverage = opts.leverage || 20;
    this.autoEnabled = opts.autoEnabled || false;
  }

  addExchange(name: string, sdk: ExchangeSDK) {
    this.exchanges.set(name, sdk);
  }

  setAutoEnabled(enabled: boolean) {
    this.autoEnabled = enabled;
  }

  getPositions(): Position[] {
    return [...this.positions];
  }

  getOpenPositions(): Position[] {
    return this.positions.filter((p) => p.status === "open");
  }

  /**
   * Process incoming signals. Auto-enter if conditions met.
   */
  async processSignals(signals: FRSignal[]): Promise<string[]> {
    if (!this.autoEnabled) return ["Auto trading disabled"];

    const openPositions = this.getOpenPositions();
    if (openPositions.length >= this.maxPositions) return ["Max positions reached"];

    const openBases = new Set(openPositions.map((p) => p.base));
    const results: string[] = [];

    for (const signal of signals) {
      if (openPositions.length + results.length >= this.maxPositions) break;
      if (openBases.has(signal.base)) continue;
      if (signal.net_income < 0.1) continue;

      try {
        if (signal.type === "p2_cross_exchange") {
          const r = await this.enterCrossExchange(signal);
          results.push(r);
        } else if (signal.type === "p3_single_leg") {
          const r = await this.enterSingleLeg(signal);
          results.push(r);
        }
      } catch (err) {
        results.push(`Error: ${signal.base} - ${err}`);
      }
    }

    return results;
  }

  private async enterCrossExchange(signal: FRSignal): Promise<string> {
    const [longEx, shortEx] = signal.exchanges;
    const longSdk = this.exchanges.get(longEx);
    const shortSdk = this.exchanges.get(shortEx);
    if (!longSdk || !shortSdk) return `Missing exchange SDK: ${longEx}/${shortEx}`;

    const leg = this.amountPerTrade / 2;

    // Long side
    const r1 = await longSdk.placeMarketOrder(signal.base, "BUY", leg, this.leverage);
    if (!r1.ok) return `Long failed on ${longEx}: ${r1.error}`;

    // Short side
    const r2 = await shortSdk.placeMarketOrder(signal.base, "SELL", leg, this.leverage);
    if (!r2.ok) {
      // Rollback long
      await longSdk.closePosition(signal.base, "LONG");
      return `Short failed on ${shortEx}, rolled back long`;
    }

    const pos: Position = {
      id: crypto.randomUUID(),
      signal_id: signal.id,
      base: signal.base,
      type: "cross_exchange",
      legs: [
        { exchange: longEx, side: "LONG", order_id: r1.orderId },
        { exchange: shortEx, side: "SHORT", order_id: r2.orderId },
      ],
      amount_usd: this.amountPerTrade,
      leverage: this.leverage,
      fr_diff: signal.fr_diff,
      hold_settles: signal.hold_settles,
      settles_received: 0,
      opened_at: new Date().toISOString(),
      status: "open",
    };
    this.positions.push(pos);
    return `Entered ${signal.base} cross: L@${longEx} S@${shortEx}`;
  }

  private async enterSingleLeg(signal: FRSignal): Promise<string> {
    const exchange = signal.exchanges[0];
    const sdk = this.exchanges.get(exchange);
    if (!sdk) return `Missing exchange SDK: ${exchange}`;

    const apiSide = signal.direction.includes("LONG") ? "BUY" : "SELL";
    const posSide = signal.direction.includes("LONG") ? "LONG" : "SHORT";

    const r = await sdk.placeMarketOrder(signal.base, apiSide, this.amountPerTrade, this.leverage);
    if (!r.ok) return `Entry failed on ${exchange}: ${r.error}`;

    const pos: Position = {
      id: crypto.randomUUID(),
      signal_id: signal.id,
      base: signal.base,
      type: "single_leg",
      legs: [{ exchange, side: posSide as "LONG" | "SHORT", order_id: r.orderId }],
      amount_usd: this.amountPerTrade,
      leverage: this.leverage,
      fr_diff: signal.fr_diff,
      hold_settles: signal.hold_settles,
      settles_received: 0,
      opened_at: new Date().toISOString(),
      status: "open",
    };
    this.positions.push(pos);
    return `Entered ${signal.base} ${posSide} on ${exchange}`;
  }

  /**
   * Check open positions for close conditions (FR settlement timing).
   */
  async checkCloses(): Promise<string[]> {
    const results: string[] = [];
    const now = Date.now();

    for (const pos of this.getOpenPositions()) {
      const elapsedH = (now - new Date(pos.opened_at).getTime()) / (1000 * 60 * 60);
      const settles = Math.floor(elapsedH / 8);
      pos.settles_received = settles;

      if (settles >= pos.hold_settles && elapsedH >= pos.hold_settles * 8 + 10 / 60) {
        const r = await this.closePosition(pos, `FR ${settles}x received`);
        results.push(r);
      } else if (settles >= 3) {
        const r = await this.closePosition(pos, `Max hold 3x reached`);
        results.push(r);
      }
    }
    return results;
  }

  private async closePosition(pos: Position, reason: string): Promise<string> {
    for (const leg of pos.legs) {
      const sdk = this.exchanges.get(leg.exchange);
      if (sdk) {
        await sdk.closePosition(pos.base, leg.side);
      }
    }
    pos.status = "closed";
    pos.close_reason = reason;
    return `Closed ${pos.base} (${reason})`;
  }
}
