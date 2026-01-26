import { logger } from "@/infrastructure/logging/logger";

import { NotificationEventRepository } from "@/domain/repositories/notificationEventRepository";
import { MessageDispatchEvent } from "@/application/dto/messageDispatchEvent";
import { NotificationEvent } from "@/domain/entities/notificationEvent";


export class IngestNotificationEvent {
  constructor(
    private readonly eventRepository: NotificationEventRepository
  ) { }

  async execute(event: MessageDispatchEvent): Promise<NotificationEvent> {
    logger.info('looking for NotificicationEvent', {
      event_id: event.event_id
    })

    // validate if the event exists into the DB
    const existing = await this.eventRepository.findByEventId(event.event_id);
    if (existing) {
      logger.info('NotificicationEvent found in the database', {
        event: existing
      })
      return existing;
    }



    // save event as NotificationEvent with PENDING state
    const notificationEvent = new NotificationEvent(
      crypto.randomUUID(),
      event.event_id,
      event.client_id,
      event.event_type,
      event.event_payload
    );

    logger.info('NotificicationEvent not found in the database, creating a new one', {
      event: notificationEvent
    })

    await this.eventRepository.save(notificationEvent);
    logger.info('notificationEvent saved', {
      notificationEvent: notificationEvent
    })

    return notificationEvent;
  }
}