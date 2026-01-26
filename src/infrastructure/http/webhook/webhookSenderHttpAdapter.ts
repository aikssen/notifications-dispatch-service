import axios, { AxiosError, AxiosInstance } from 'axios';

import { logger } from '@/infrastructure/logging/logger';
import { logBanner } from '@/infrastructure/logging/logBanner';
import {
    WebhookSenderPort,
    WebhookResponse,
} from '@/application/ports/webhookSenderPort';

// send notification to the url registered as webhook
// catch the response to be saved later
export class WebhookSenderHttpAdapter implements WebhookSenderPort {
    constructor(
        private readonly timeoutMs: number,
        private readonly httpClient: AxiosInstance = axios
    ) { }

    async send(
        url: string,
        method: string,
        payload: any,
        headers: Record<string, string>
    ): Promise<WebhookResponse> {
        try {
            logger.info(logBanner('CALL WEBHOOK'));
            logger.info('calling registered webhook', {
                url,
                method: method,
                payload: payload,
            });
            const response = await this.httpClient.request({
                url,
                method,
                data: payload,
                headers,
                timeout: this.timeoutMs,
                validateStatus: () => true,
            });

            logger.info(logBanner('RESPONSE WEBHOOK'));
            logger.info('respponse from registered webhook', {
                url,
                method: method,
                statusCode: response.status,
                body: response.data,
            });

            return {
                statusCode: response.status,
                body: response.data,
            };
        } catch (err) {
            throw this.mapError(err);
        }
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