import { v4 as uuid } from 'uuid';

import { NotificationEventRepository } from '../../domain/repositories/notificationEventRepository';
import { DispatchNotification } from './dispatchNotification';
import { MessageDispatchEvent } from '../dto/messageDispatchEvent';
import { NotificationEvent } from '../../domain/entities/notificationEvent';
import { NotificationEventState } from '../../domain/value-objects/notificationEventState';


export class HandleMessageDispatchEvent {
  constructor(
    private readonly eventRepository: NotificationEventRepository,
    private readonly dispatchNotification: DispatchNotification
  ) {}

  async execute(event: MessageDispatchEvent): Promise<void> {
    const notificationEventId =
      event.notification_event_id ?? uuid();

    let notificationEvent = await this.eventRepository.findById(
      notificationEventId
    );

    if (!notificationEvent) {
      notificationEvent = new NotificationEvent(
        notificationEventId,
        event.event_id,
        event.client_id,
        event.event_type,
        event.event_payload,
        NotificationEventState.PENDING
      );

      await this.eventRepository.save(notificationEvent);
    }

    await this.dispatchNotification.execute({
      notificationEventId: notificationEvent.id,
      dispatchSource: event.dispatch_source
    });
  }
}