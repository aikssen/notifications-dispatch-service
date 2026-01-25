import { DispatchSource } from '../../domain/value-objects/dispatchSource';

export interface DispatchNotificationCommand {
  notificationEventId: string;
  dispatchSource: DispatchSource;
}