import { NotificationEvent } from '../entities/notificationEvent';
import { NotificationEventState } from '../value-objects/notificationEventState';

export interface NotificationEventRepository {
    save(event: NotificationEvent): Promise<void>;

    findById(
        notificationEventId: string
    ): Promise<NotificationEvent | null>;

    updateState(
        notificationEventId: string,
        newState: NotificationEventState
    ): Promise<void>;
}