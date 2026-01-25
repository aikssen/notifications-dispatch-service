export const subscriptionConfig = {
  baseUrl: process.env.SUBSCRIPTIONS_BASE_URL || '',
  timeoutMs: Number(process.env.SUBSCRIPTIONS_HTTP_TIMEOUT_MS) || 3000,
};