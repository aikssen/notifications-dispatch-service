import { NotificationEvent } from '@/domain/entities/notificationEvent';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';

export interface NotificationEventRepository {
    save(event: NotificationEvent): Promise<void>;

    findByEventId(
        notificationEventId: string
    ): Promise<NotificationEvent | null>;

    updateState(
        notificationEventId: string,
        newState: NotificationEventState
    ): Promise<void>;
}