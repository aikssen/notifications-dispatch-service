import axios, { AxiosError, AxiosInstance } from 'axios';
import {
    SubscriptionResolverPort,
    ResolvedSubscription,
} from '../../../domain/ports/subscriptionResolverPort';

export class SubscriptionResolverHttpAdapter
    implements SubscriptionResolverPort {

    constructor(
        private readonly baseUrl: string,
        private readonly timeoutMs: number,
        private readonly httpClient: AxiosInstance = axios
    ) { }

    async resolve(
        clientId: string,
        eventType: string
    ): Promise<ResolvedSubscription | null> {
        try {
            const response = await this.httpClient.get(
                `${this.baseUrl}/subscriptions/resolve`,
                {
                    params: {
                        client_id: clientId,
                        event_type: eventType,
                    },
                    timeout: this.timeoutMs,
                    validateStatus: () => true,
                }
            );

            if (response.status === 404) {
                return null;
            }

            if (response.status !== 200) {
                throw new Error(
                    `Subscription service error: ${response.status}`
                );
            }

            return {
                webhookUrl: response.data.webhook_url,
                httpMethod: response.data.http_method,
                expectedStatus: response.data.expected_status,
            };
        } catch (error) {
            throw this.mapError(error);
        }
    }

    private mapError(error: unknown): Error {
        if (axios.isAxiosError(error)) {
            return new Error(
                error.message || 'Failed to resolve subscription'
            );
        }

        return error instanceof Error
            ? error
            : new Error('Unknown subscription resolver error');
    }
}