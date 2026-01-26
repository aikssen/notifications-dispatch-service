import axios, { AxiosError, AxiosInstance } from 'axios';
import { logger } from '@/infrastructure/logging/logger';
import { logBanner } from '@/infrastructure/logging/logBanner';

import {
    SubscriptionResolverPort,
    ResolvedSubscription,
} from '@/application/ports/subscriptionResolverPort';

// validate if the event can be dispatched, call /subscriptions/resolve
// validate client_id and event to get the information to send the notification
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
            const url = `${this.baseUrl}/subscriptions/resolve`
            logger.info(logBanner('CALL SUBS VALIDATION'));
            logger.info('getting subscription from', {
                url
            });
            const response = await this.httpClient.get(
                url,
                {
                    params: {
                        client_id: clientId,
                        event_type: eventType,
                    },
                    timeout: this.timeoutMs,
                    validateStatus: () => true,
                }
            );

            logger.info(logBanner('RESPONSE FROM SUBS'));
            logger.info('Calling subscriptions service', {
                url,
                method: 'GET',
                status: response.status,
                response: response.data,
            });

            if (response.status === 404) {
                logger.error('no subscription found', {
                    clientId: clientId,
                    eventType: eventType
                });
                return null;
            }

            if (response.status !== 200) {
                logger.error('error from subscription service', {
                    clientId: clientId,
                    eventType: eventType
                });
                throw new Error(
                    `Subscription service error: ${response.status}`
                );
            }

            logger.info('subscription found', {
                clientId: clientId,
                eventType: eventType,
                webhookUrl: response.data.webhook_url,
                httpMethod: response.data.http_method,
                expectedStatus: response.data.expected_status,
            });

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