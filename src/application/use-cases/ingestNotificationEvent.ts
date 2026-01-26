import { logger } from "@/infrastructure/logging/logger";

import { NotificationEventRepository } from "@/domain/repositories/notificationEventRepository";
import { MessageDispatchEvent } from "@/application/dto/messageDispatchEvent";
import { NotificationEvent } from "@/domain/entities/notificationEvent";


export class IngestNotificationEvent {
  constructor(
    private readonly eventRepository: NotificationEventRepository
  ) {}

  async execute(event: MessageDispatchEvent): Promise<NotificationEvent> {
    // validate if the event exists into the DB
    const existing = await this.eventRepository.findByEventId(event.event_id);
    if (existing) {
        // TODO: if exists check retry
      return existing; // idempotencia
    }

    // save event as NotificationEvent with PENDING state
    const notificationEvent = new NotificationEvent(
      crypto.randomUUID(),
      event.event_id,
      event.client_id,
      event.event_type,
      event.event_payload
    );

    await this.eventRepository.save(notificationEvent);
    logger.info('notificationEvent saved', {
        notificationEvent: notificationEvent
    })

    return notificationEvent;
  }
}