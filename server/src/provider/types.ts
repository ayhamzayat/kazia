export type RechargeNetwork = "MTN" | "SYRIATEL";

export type ProviderOrderRequest = {
  network: RechargeNetwork;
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

export type ProviderBalance = {
  balance: number;
  currency: string;
};

/**
 * Internal Kazia adapter contract.
 * Implementations must connect to an authorized direct carrier/distributor
 * channel. Never simulate a successful top-up or expose provider secrets to clients.
 */
export interface RechargeProvider {
  readonly network: RechargeNetwork;
  isConfigured(): boolean;
  createOrder(input: ProviderOrderRequest): Promise<ProviderOrderResult>;
  getBalance(): Promise<ProviderBalance>;
}
