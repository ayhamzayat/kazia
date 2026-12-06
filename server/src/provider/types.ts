export type ProviderOrderRequest = {
  serviceCode: string;
  recipient: string;
  amount: number;
  clientReference: string;
};

export type ProviderOrderResult = {
  accepted: boolean;
  providerReference?: string;
  status: "PENDING" | "SUCCESS" | "FAILED";
  message?: string;
};

export interface RechargeProvider {
  readonly name: string;
  isConfigured(): boolean;
  createOrder(input: ProviderOrderRequest): Promise<ProviderOrderResult>;
  getBalance(): Promise<{ balance: number; currency: string }>;
}

/**
 * RTC integration is deliberately fail-closed until RTC supplies the current
 * merchant API specification and credentials. Never simulate a successful top-up.
 */
export class RtcProvider implements RechargeProvider {
  readonly name = "RTC";

  isConfigured(): boolean {
    return process.env.RTC_ENABLED === "true"
      && Boolean(process.env.RTC_BASE_URL)
      && Boolean(process.env.RTC_API_KEY);
  }

  async createOrder(_input: ProviderOrderRequest): Promise<ProviderOrderResult> {
    throw new Error("RTC_NOT_CONFIGURED: add verified RTC merchant API details before enabling live orders.");
  }

  async getBalance(): Promise<{ balance: number; currency: string }> {
    throw new Error("RTC_NOT_CONFIGURED: RTC merchant API credentials are not configured.");
  }
}
