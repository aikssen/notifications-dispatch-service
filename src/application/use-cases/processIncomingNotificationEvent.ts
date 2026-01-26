import { MessageDispatchEvent } from "@/application/dto/messageDispatchEvent";
import { DispatchNotification } from "@/application/use-cases/dispatchNotification";
import { IngestNotificationEvent } from "@/application/use-cases/ingestNotificationEvent";

export class ProcessIncomingNotificationEvent {
  constructor(
    private readonly ingestNotificationEvent: IngestNotificationEvent,
    private readonly dispatchNotification: DispatchNotification
  ) {}

  async execute(message: MessageDispatchEvent): Promise<void> {
    // Ingest (idempotent)
    const notificationEvent =
      await this.ingestNotificationEvent.execute(message);

    if (!notificationEvent.canBeDispatched()) {
      return;
    }

    // Dispatch
    await this.dispatchNotification.execute({
      notificationEventId: notificationEvent.eventId,
      dispatchSource: message.dispatch_source,
    });
  }
}