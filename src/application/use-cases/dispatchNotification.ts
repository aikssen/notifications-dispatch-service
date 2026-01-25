import { randomUUID } from 'crypto';

import { NotificationEventRepository } from '../../domain/repositories/notificationEventRepository';
import { NotificationAttemptRepository } from '../../domain/repositories/notificationAttemptRepository';
import { WebhookSenderPort } from '../../domain/ports/webhookSenderPort';
import { NotificationAttempt } from '../../domain/entities/notificationAttempt';
import { NotificationEventState } from '../../domain/value-objects/notificationEventState';
import { DispatchNotificationCommand } from '../dto/dispatchNotificationCommand';
import { SubscriptionResolverPort } from '../../domain/ports/subscriptionResolverPort';
import { DeliveryStatus } from '../../domain/value-objects/deliveryStatus';

export class DispatchNotification {
    constructor(
        private readonly eventRepository: NotificationEventRepository,
        private readonly attemptRepository: NotificationAttemptRepository,
        private readonly subscriptionResolver: SubscriptionResolverPort,
        private readonly webhookSender: WebhookSenderPort
    ) { }

    async execute(command: DispatchNotificationCommand): Promise<void> {
        const event = await this.eventRepository.findById(
            command.notificationEventId
        );

        if (!event || !event.canBeDispatched()) {
            return;
        }

        const subscription = await this.subscriptionResolver.resolve(
            event.clientId,
            event.eventType
        );

        if (!subscription) {
            // No subscription → nothing to dispatch
            return;
        }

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

            await this.attemptRepository.save(attempt);
            await this.eventRepository.updateState(
                event.id,
                NotificationEventState.DELIVERED
            );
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

            await this.attemptRepository.save(attempt);
            await this.eventRepository.updateState(
                event.id,
                NotificationEventState.FAILED
            );
        }
    }
}