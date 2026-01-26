import { NotificationAttempt } from '@/domain/entities/notificationAttempt';

export interface NotificationAttemptRepository {
    save(attempt: NotificationAttempt): Promise<void>;
    getNextAttemptNumber(notificationEventId: string): Promise<number>;

    findByNotificationEventId(
        notificationEventId: string
    ): Promise<NotificationAttempt[]>;

    countByNotificationEventId(
        notificationEventId: string
    ): Promise<number>;
}