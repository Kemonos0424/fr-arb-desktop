/**
 * Exchange SDK — TypeScript implementation of exchange API integrations.
 * Ported from Python exchanges/ module.
 */
import crypto from "crypto";

export interface OrderResult {
  ok: boolean;
  orderId?: string;
  error?: string;
}

export interface ExchangeSDK {
  name: string;
  placeMarketOrder(base: string, side: "BUY" | "SELL", amountUsd: number, leverage: number): Promise<OrderResult>;
  closePosition(base: string, positionSide: "LONG" | "SHORT"): Promise<OrderResult>;
  getBalance(): Promise<{ equity: number }>;
}

// ── BingX ──

export class BingXSDK implements ExchangeSDK {
  name = "bingx";
  private apiKey: string;
  private secretKey: string;
  private baseUrl = "https://open-api.bingx.com";

  constructor(apiKey: string, secretKey: string) {
    this.apiKey = apiKey;
    this.secretKey = secretKey;
  }

  private sign(params: Record<string, string>): string {
    const query = new URLSearchParams(params).toString();
    return crypto.createHmac("sha256", this.secretKey).update(query).digest("hex");
  }

  private async request(method: string, path: string, params: Record<string, string> = {}): Promise<unknown> {
    params.timestamp = Date.now().toString();
    params.signature = this.sign(params);
    const query = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}${path}?${query}`;
    const res = await fetch(url, {
      method,
      headers: { "X-BX-APIKEY": this.apiKey },
    });
    return res.json();
  }

  async placeMarketOrder(base: string, side: "BUY" | "SELL", amountUsd: number, leverage: number): Promise<OrderResult> {
    try {
      // Set leverage
      await this.request("POST", "/openApi/swap/v2/trade/leverage", {
        symbol: `${base}-USDT`, side: "BOTH", leverage: leverage.toString(),
      });

      const data = await this.request("POST", "/openApi/swap/v2/trade/order", {
        symbol: `${base}-USDT`, side, type: "MARKET",
        positionSide: side === "BUY" ? "LONG" : "SHORT",
        quoteOrderQty: amountUsd.toString(),
      }) as { code?: number; data?: { order?: { orderId?: string } } };

      if (data.code === 0 && data.data?.order?.orderId) {
        return { ok: true, orderId: data.data.order.orderId };
      }
      return { ok: false, error: JSON.stringify(data) };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async closePosition(base: string, positionSide: "LONG" | "SHORT"): Promise<OrderResult> {
    try {
      const side = positionSide === "LONG" ? "SELL" : "BUY";
      const data = await this.request("POST", "/openApi/swap/v2/trade/closePosition", {
        symbol: `${base}-USDT`, positionSide,
      }) as { code?: number };
      return { ok: data.code === 0 };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async getBalance(): Promise<{ equity: number }> {
    const data = await this.request("GET", "/openApi/swap/v2/user/balance") as {
      data?: { balance?: { equity?: string } };
    };
    return { equity: parseFloat(data.data?.balance?.equity || "0") };
  }
}

// ── Bitget ──

export class BitgetSDK implements ExchangeSDK {
  name = "bitget";
  private apiKey: string;
  private secretKey: string;
  private passphrase: string;
  private baseUrl = "https://api.bitget.com";

  constructor(apiKey: string, secretKey: string, passphrase: string) {
    this.apiKey = apiKey;
    this.secretKey = secretKey;
    this.passphrase = passphrase;
  }

  private sign(ts: string, method: string, path: string, body: string): string {
    const msg = ts + method + path + body;
    return crypto.createHmac("sha256", this.secretKey).update(msg).digest("base64");
  }

  private async request(method: string, path: string, body?: unknown): Promise<unknown> {
    const ts = Date.now().toString();
    const bodyStr = body ? JSON.stringify(body) : "";
    const signature = this.sign(ts, method, path, bodyStr);

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        "ACCESS-KEY": this.apiKey,
        "ACCESS-SIGN": signature,
        "ACCESS-TIMESTAMP": ts,
        "ACCESS-PASSPHRASE": this.passphrase,
        "Content-Type": "application/json",
      },
      body: body ? bodyStr : undefined,
    });
    return res.json();
  }

  async placeMarketOrder(base: string, side: "BUY" | "SELL", amountUsd: number, leverage: number): Promise<OrderResult> {
    try {
      const symbol = `${base}USDT`;
      // Set leverage
      await this.request("POST", "/api/v2/mix/account/set-leverage", {
        symbol, productType: "USDT-FUTURES", marginCoin: "USDT",
        leverage: leverage.toString(), holdSide: side === "BUY" ? "long" : "short",
      });

      const data = await this.request("POST", "/api/v2/mix/order/place-order", {
        symbol, productType: "USDT-FUTURES", marginMode: "crossed", marginCoin: "USDT",
        side: side.toLowerCase(), tradeSide: side === "BUY" ? "open" : "open",
        orderType: "market", size: amountUsd.toString(),
      }) as { code?: string; data?: { orderId?: string } };

      if (data.code === "00000" && data.data?.orderId) {
        return { ok: true, orderId: data.data.orderId };
      }
      return { ok: false, error: JSON.stringify(data) };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async closePosition(base: string, positionSide: "LONG" | "SHORT"): Promise<OrderResult> {
    try {
      const symbol = `${base}USDT`;
      const data = await this.request("POST", "/api/v2/mix/order/close-positions", {
        symbol, productType: "USDT-FUTURES", holdSide: positionSide.toLowerCase(),
      }) as { code?: string };
      return { ok: data.code === "00000" };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async getBalance(): Promise<{ equity: number }> {
    const data = await this.request("GET", "/api/v2/mix/account/accounts?productType=USDT-FUTURES") as {
      data?: { marginCoin?: string; equity?: string }[];
    };
    const usdt = data.data?.find((a) => a.marginCoin === "USDT");
    return { equity: parseFloat(usdt?.equity || "0") };
  }
}

// ── BitMart ──

export class BitMartSDK implements ExchangeSDK {
  name = "bitmart";
  private apiKey: string;
  private secretKey: string;
  private memo: string;
  private baseUrl = "https://api-cloud.bitmart.com";

  constructor(apiKey: string, secretKey: string, memo: string) {
    this.apiKey = apiKey;
    this.secretKey = secretKey;
    this.memo = memo;
  }

  private sign(ts: string, body: string): string {
    const msg = `${ts}#${this.memo}#${body}`;
    return crypto.createHmac("sha256", this.secretKey).update(msg).digest("hex");
  }

  private async request(method: string, path: string, body?: unknown): Promise<unknown> {
    const ts = Date.now().toString();
    const bodyStr = body ? JSON.stringify(body) : "";
    const signature = this.sign(ts, bodyStr);

    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        "X-BM-KEY": this.apiKey,
        "X-BM-SIGN": signature,
        "X-BM-TIMESTAMP": ts,
        "Content-Type": "application/json",
      },
      body: body ? bodyStr : undefined,
    });
    return res.json();
  }

  async placeMarketOrder(base: string, side: "BUY" | "SELL", amountUsd: number, leverage: number): Promise<OrderResult> {
    try {
      const symbol = `${base}USDT`;
      // Set leverage
      await this.request("POST", "/contract/private/submit-leverage", {
        symbol, leverage: leverage.toString(), open_type: "cross",
      });

      const sideNum = side === "BUY" ? 1 : 4; // 1=open_long, 4=open_short
      const data = await this.request("POST", "/contract/private/submit-order", {
        symbol, side: sideNum, type: "market",
        size: Math.floor(amountUsd / 10), // BitMart uses lots (1 lot = 10 USDT typically)
        leverage: leverage.toString(), open_type: "cross",
      }) as { code?: number; data?: { order_id?: number } };

      if (data.code === 1000 && data.data?.order_id) {
        return { ok: true, orderId: data.data.order_id.toString() };
      }
      return { ok: false, error: JSON.stringify(data) };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async closePosition(base: string, positionSide: "LONG" | "SHORT"): Promise<OrderResult> {
    try {
      const symbol = `${base}USDT`;
      const sideNum = positionSide === "LONG" ? 2 : 3; // 2=close_long, 3=close_short
      const data = await this.request("POST", "/contract/private/submit-order", {
        symbol, side: sideNum, type: "market", size: 0, // 0 = close all
        leverage: "20", open_type: "cross",
      }) as { code?: number };
      return { ok: data.code === 1000 };
    } catch (e) {
      return { ok: false, error: String(e) };
    }
  }

  async getBalance(): Promise<{ equity: number }> {
    const data = await this.request("GET", "/contract/private/assets-detail") as {
      data?: { available_balance?: string }[];
    };
    const balance = data.data?.[0]?.available_balance || "0";
    return { equity: parseFloat(balance) };
  }
}
