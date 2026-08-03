import { NotificationAttempt } from '@/domain/entities/notificationAttempt';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';

export interface NotificationAttemptRepository {
    saveWithEventState(
        attempt: NotificationAttempt,
        eventState: NotificationEventState
    ): Promise<void>;

    findByNotificationEventId(
        notificationEventId: string
    ): Promise<NotificationAttempt[]>;

    countByNotificationEventId(
        notificationEventId: string
    ): Promise<number>;
}
