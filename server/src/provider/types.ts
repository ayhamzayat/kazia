/**
 * Provider boundary for authorized direct carrier/distributor integrations.
 *
 * This file defines contracts only. It deliberately contains no carrier URLs,
 * credentials, simulated implementation, or success fallback.
 */
export type RechargeNetwork = "MTN" | "SYRIATEL";

export type ProviderOrderStatus = "PENDING" | "SUCCEEDED" | "FAILED" | "UNKNOWN";

export type ProviderOrderRequest = {
  network: RechargeNetwork;
  serviceCode: string;
  recipient: string;
  amount: number;
  /** Stable Kazia order id; never generate a new value when retrying. */
  clientReference: string;
  /** Provider-side deduplication key; must remain stable across retries. */
  idempotencyKey: string;
};

export type ProviderOrderResult = {
  /** UNKNOWN means the request outcome could not be established safely. */
  status: ProviderOrderStatus;
  providerReference?: string;
  message?: string;
};

export type ProviderOrderQuery = {
  clientReference: string;
  providerReference?: string;
};

export type ProviderBalance = {
  balance: number;
  currency: string;
};

export type ProviderWebhookHeaders = Readonly<Record<string, string | string[] | undefined>>;

export type VerifiedProviderEvent = {
  eventId: string;
  clientReference: string;
  providerReference?: string;
  status: Exclude<ProviderOrderStatus, "UNKNOWN">;
  occurredAt: Date;
  /** Provider-specific payload is retained only after signature verification. */
  payload: unknown;
};

/**
 * Implementations must:
 * - use official documented endpoints and server-side credentials only;
 * - pass idempotencyKey through to the provider when supported;
 * - return UNKNOWN for timeouts/ambiguous outcomes (never guess FAILED/SUCCEEDED);
 * - verify webhook signatures against the exact raw request body;
 * - enforce timestamp tolerance and unique event IDs to prevent replay;
 * - support status lookup and reconciliation for pending/unknown orders.
 */
export interface RechargeProvider {
  readonly network: RechargeNetwork;
  isConfigured(): boolean;
  createOrder(input: ProviderOrderRequest): Promise<ProviderOrderResult>;
  getOrderStatus(input: ProviderOrderQuery): Promise<ProviderOrderResult>;
  getBalance(): Promise<ProviderBalance>;
  verifyWebhook(
    rawBody: Buffer,
    headers: ProviderWebhookHeaders,
  ): Promise<VerifiedProviderEvent | null>;
}

/** No-op base used until a real, authorized carrier adapter is implemented. */
export abstract class UnconfiguredRechargeProvider implements RechargeProvider {
  abstract readonly network: RechargeNetwork;

  isConfigured(): boolean {
    return false;
  }

  async createOrder(_input: ProviderOrderRequest): Promise<ProviderOrderResult> {
    return { status: "UNKNOWN", message: "PROVIDER_NOT_CONFIGURED" };
  }

  async getOrderStatus(_input: ProviderOrderQuery): Promise<ProviderOrderResult> {
    return { status: "UNKNOWN", message: "PROVIDER_NOT_CONFIGURED" };
  }

  async getBalance(): Promise<ProviderBalance> {
    throw new Error("PROVIDER_NOT_CONFIGURED");
  }

  async verifyWebhook(
    _rawBody: Buffer,
    _headers: ProviderWebhookHeaders,
  ): Promise<VerifiedProviderEvent | null> {
    return null;
  }
}
