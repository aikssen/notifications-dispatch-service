import { DispatchSource } from '../../domain/value-objects/dispatchSource';

export interface MessageDispatchEvent {
  event_id: string;
  notification_event_id?: string;
  client_id: string;
  event_type: string;
  event_payload: object;
  dispatch_source: DispatchSource;
  timestamp: string;
}