import axios, { AxiosError, AxiosInstance } from 'axios';

import {
    WebhookSenderPort,
    WebhookResponse,
} from '../../../domain/ports/webhookSenderPort';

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
            const response = await this.httpClient.request({
                url,
                method,
                data: payload,
                headers,
                timeout: this.timeoutMs,
                validateStatus: () => true,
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