export interface ResolvedSubscription {
  webhookUrl: string;
  httpMethod: string;
  expectedStatus: number;
}

export interface SubscriptionResolverPort {
  resolve(
    clientId: string,
    eventType: string
  ): Promise<ResolvedSubscription | null>;
}