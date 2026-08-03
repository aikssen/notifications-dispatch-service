import { randomUUID } from 'crypto';
import { logger } from '@/infrastructure/logging/logger';

import { NotificationEventRepository } from '@/domain/repositories/notificationEventRepository';
import { NotificationAttemptRepository } from '@/domain/repositories/notificationAttemptRepository';
import { WebhookSenderPort } from '@/application/ports/webhookSenderPort';
import { NotificationAttempt } from '@/domain/entities/notificationAttempt';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';
import { DispatchNotificationCommand } from '../dto/dispatchNotificationCommand';
import { SubscriptionResolverPort } from '@/application/ports/subscriptionResolverPort';
import { DeliveryStatus } from '@/domain/value-objects/deliveryStatus';

export class DispatchNotification {
    constructor(
        private readonly eventRepository: NotificationEventRepository,
        private readonly attemptRepository: NotificationAttemptRepository,
        private readonly subscriptionResolver: SubscriptionResolverPort,
        private readonly webhookSender: WebhookSenderPort
    ) { }

    private buildAttempt(params: {
        eventId: string;
        attemptNumber: number;
        dispatchSource: any;
        webhookUrl: string;
        method: string;
        payload: object;
        status: DeliveryStatus;
        responseStatus?: number;
        responseBody?: unknown;
        errorMessage?: string;
    }): NotificationAttempt {
        return new NotificationAttempt(
            randomUUID(),
            params.eventId,
            params.attemptNumber,
            params.dispatchSource,
            params.status,
            params.webhookUrl,
            params.method,
            params.payload,
            params.responseStatus,
            params.responseBody,
            params.errorMessage
        );
    }

    async execute(command: DispatchNotificationCommand): Promise<void> {
        // get event by id from the database
        const event = await this.eventRepository.findByEventId(
            command.notificationEventId
        );

        logger.info('event found into de database', {
            event: event
        });

        // validate if the event is in the correct state to be send as notification
        // PENDING - as it was create coming from kafka
        // RETRYING - if it was requeue
        if (!event || !event.canBeDispatched()) {
            logger.info('NotificicationEvent is not suitable for dispatch, incorrect state', {
                eventId: event?.eventId,
                clientId: event?.clientId,
                eventType: event?.eventType,
                eventState: event?.state
            })
            return;
        }

        // validate if the event has a subscription
        // /resolve must valida the client and event_type for the event
        const subscription = await this.subscriptionResolver.resolve(
            event.clientId,
            event.eventType
        );

        if (!subscription) {
            // No subscription → nothing to dispatch
            logger.error('no event subscription found')
            return;
        }

        logger.info('event subscription validated')

        const attemptNumber =
            await this.attemptRepository.getNextAttemptNumber(event.id);

        try {
            const response = await this.webhookSender.send(
                subscription.webhookUrl,
                subscription.httpMethod,
                event.eventPayload,
                {
                    'X-Notification-Event-Id': event.id,
                    'X-Event-Type': event.eventType,
                    'X-Dispatch-Source': command.dispatchSource,
                    'X-Client-Id': event.clientId,
                }
            );

            logger.debug('response from webhook', {
                response: response
            })

            const isSuccess =
                response.statusCode === subscription.expectedStatus;

            // prepare atempt to be saved
            const attempt = this.buildAttempt({
                eventId: event.id,
                attemptNumber,
                dispatchSource: command.dispatchSource,
                webhookUrl: subscription.webhookUrl,
                method: subscription.httpMethod,
                payload: event.eventPayload,
                status: isSuccess ? DeliveryStatus.SUCCESS : DeliveryStatus.FAILED,
                responseStatus: response.statusCode,
                responseBody: response.body,
                errorMessage: isSuccess
                    ? undefined
                    : `Unexpected HTTP status: expected ${subscription.expectedStatus}, received ${response.statusCode}`,
            });

            // save atempt and update event global state 
            await this.attemptRepository.save(attempt);
            await this.eventRepository.updateState(
                event.id,
                isSuccess
                    ? NotificationEventState.DELIVERED
                    : NotificationEventState.FAILED
            );

            logger.info(
                isSuccess
                    ? 'attempt executed successfully - DELIVERED'
                    : 'attempt failed with HTTP error - FAILED',
                { attempt }
            );
        } catch (error: any) {
            const attempt = this.buildAttempt({
                eventId: event.id,
                attemptNumber,
                dispatchSource: command.dispatchSource,
                webhookUrl: subscription.webhookUrl,
                method: subscription.httpMethod,
                payload: event.eventPayload,
                status: DeliveryStatus.FAILED,
                responseStatus: error?.statusCode,
                responseBody: error?.responseBody,
                errorMessage: error?.message ?? 'Unknown webhook error',
            });

            // save atempt and update event global state 
            await this.attemptRepository.save(attempt);
            await this.eventRepository.updateState(
                event.id,
                NotificationEventState.FAILED
            );

            logger.error('attempt failed due to technical error - FAILED', { attempt });
        }
    }
}
