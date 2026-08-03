import { NotificationAttempt } from '@/domain/entities/notificationAttempt';

export interface NotificationAttemptRepository {
    save(attempt: NotificationAttempt): Promise<void>;

    findByNotificationEventId(
        notificationEventId: string
    ): Promise<NotificationAttempt[]>;

    countByNotificationEventId(
        notificationEventId: string
    ): Promise<number>;
}
