export const httpConfig = {
  webhookTimeoutMs: Number(process.env.WEBHOOK_HTTP_TIMEOUT_MS) || 5000,
};