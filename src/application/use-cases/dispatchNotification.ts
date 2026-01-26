import { randomUUID } from 'crypto';
import { logger } from '@/infrastructure/logging/logger';

import { NotificationEventRepository } from '@/domain/repositories/notificationEventRepository';
import { NotificationAttemptRepository } from '@/domain/repositories/notificationAttemptRepository';
import { WebhookSenderPort } from '@/domain/ports/webhookSenderPort';
import { NotificationAttempt } from '@/domain/entities/notificationAttempt';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';
import { DispatchNotificationCommand } from '../dto/dispatchNotificationCommand';
import { SubscriptionResolverPort } from '@/domain/ports/subscriptionResolverPort';
import { DeliveryStatus } from '@/domain/value-objects/deliveryStatus';

export class DispatchNotification {
    constructor(
        private readonly eventRepository: NotificationEventRepository,
        private readonly attemptRepository: NotificationAttemptRepository,
        private readonly subscriptionResolver: SubscriptionResolverPort,
        private readonly webhookSender: WebhookSenderPort
    ) { }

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
            logger.info('event can\'t be dispached', {
                eventId: event?.eventId,
                clientId: event?.clientId,
                eventType: event?.eventType,
                payload: event?.eventPayload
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

            // prepate atempt to be saved
            const attempt = new NotificationAttempt(
                randomUUID(),
                event.id,
                attemptNumber,
                command.dispatchSource,
                DeliveryStatus.SUCCESS,
                subscription.webhookUrl,
                subscription.httpMethod,
                event.eventPayload,
                response.statusCode,
                response.body
            );

            // save atempt and update event global state 
            await this.attemptRepository.save(attempt);
            await this.eventRepository.updateState(
                event.id,
                NotificationEventState.DELIVERED
            );
            logger.info('atempt executed and saved into the database - DELIVERED', {
                attempt: attempt,
            })
        } catch (error: any) {
            const attempt = new NotificationAttempt(
                randomUUID(),
                event.id,
                attemptNumber,
                command.dispatchSource,
                DeliveryStatus.FAILED,
                subscription.webhookUrl,
                subscription.httpMethod,
                event.eventPayload,
                error?.statusCode,
                error?.body,
                error?.message
            );

            // save atempt and update event global state 
            await this.attemptRepository.save(attempt);
            await this.eventRepository.updateState(
                event.id,
                NotificationEventState.FAILED
            );

            logger.info('attempt executed and saved into the database - FAILED', {
                attempt: attempt,
            })
        }
    }
}