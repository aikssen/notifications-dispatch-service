import axios, { AxiosError, AxiosInstance } from 'axios';

import { logger } from '@/infrastructure/logging/logger';
import { logBanner } from '@/infrastructure/logging/logBanner';
import {
    WebhookSenderPort,
    WebhookResponse,
} from '@/application/ports/webhookSenderPort';
import {
  WebhookTargetValidator,
  WebhookTargetValidatorPort,
} from '@/infrastructure/http/webhook/webhookTargetValidator';

const sleep = (ms: number): Promise<void> =>
  new Promise(resolve => setTimeout(resolve, ms));

// send notification to the url registered as webhook
// catch the response to be saved later
export class WebhookSenderHttpAdapter implements WebhookSenderPort {
  constructor(
    private readonly timeoutMs: number,
    private readonly maxRetries: number = 3,
    private readonly retryDelayMs: number = 500,
    private readonly httpClient: AxiosInstance = axios,
    private readonly targetValidator: WebhookTargetValidatorPort =
      new WebhookTargetValidator()
  ) {}

  async send(
    url: string,
    method: string,
    payload: any,
    headers: Record<string, string>
  ): Promise<WebhookResponse> {

    const targetUrl = this.targetValidator.validate(url);

    let attempt = 0;
    let lastError: Error | null = null;

    while (attempt <= this.maxRetries) {
      try {
        attempt++;

        logger.info(logBanner('CALL WEBHOOK'), {
          attempt,
          maxRetries: this.maxRetries,
        });

        const response = await this.httpClient.request({
          url: targetUrl,
          method,
          data: payload,
          headers,
          timeout: this.timeoutMs,
          maxRedirects: 0,
          proxy: false,
          validateStatus: () => true,
        });

        logger.info('Webhook response received', {
          statusCode: response.status,
          attempt,
        });

        // SUCCESS → exit
        if (response.status >= 200 && response.status < 300) {
          return {
            statusCode: response.status,
            body: response.data,
          };
        }

        // Redirects and client errors are terminal and must not be retried.
        if (response.status >= 300 && response.status < 500) {
          return {
            statusCode: response.status,
            body: response.data,
          };
        }

        // 5xx → retry
        lastError = new Error(`Webhook server error ${response.status}`);
        (lastError as any).statusCode = response.status;
        (lastError as any).body = response.data;

      } catch (err) {
        lastError = this.mapError(err);

        logger.warn('Webhook attempt failed', {
          attempt,
          error: lastError.message,
        });
      }

      if (attempt <= this.maxRetries) {
        logger.info('Retrying webhook...', {
          nextAttempt: attempt + 1,
          delayMs: this.retryDelayMs,
        });
        await sleep(this.retryDelayMs);
      }
    }

    logger.error('Webhook failed after max retries', {
      maxRetries: this.maxRetries,
      error: lastError,
    });

    throw lastError!;
  }

  private mapError(error: unknown): Error {
    if (axios.isAxiosError(error)) {
      const enrichedError: any = new Error(
        error.message || 'Webhook request failed'
      );

      if (error.response) {
        enrichedError.statusCode = error.response.status;
        enrichedError.body = error.response.data;
      }

      return enrichedError;
    }

    return error instanceof Error
      ? error
      : new Error('Unknown webhook error');
  }
}
