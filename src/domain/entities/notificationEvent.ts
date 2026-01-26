import { NotificationEventState } from '@/domain/value-objects/notificationEventState';

export class NotificationEvent {
  public state: NotificationEventState;
  public readonly createdAt: Date;
  public updatedAt: Date;

  constructor(
    public readonly id: string,
    public readonly eventId: string,
    public readonly clientId: string,
    public readonly eventType: string,
    public readonly eventPayload: object,
    state: NotificationEventState = NotificationEventState.PENDING,
    createdAt: Date = new Date(),
    updatedAt: Date = new Date()
  ) {
    this.state = state;
    this.createdAt = createdAt;
    this.updatedAt = updatedAt;
  }

  canBeDispatched(): boolean {
    return (
      this.state === NotificationEventState.PENDING ||
      this.state === NotificationEventState.RETRYING
    );
  }

  markAsDelivered(): void {
    this.state = NotificationEventState.DELIVERED;
    this.updatedAt = new Date();
  }

  markAsFailed(): void {
    this.state = NotificationEventState.FAILED;
    this.updatedAt = new Date();
  }

  markAsRetrying(): void {
    this.state = NotificationEventState.RETRYING;
    this.updatedAt = new Date();
  }
}