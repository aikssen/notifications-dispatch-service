import { DispatchSource } from '@/domain/value-objects/dispatchSource';
import { MessageDispatchEvent } from '@/application/dto/messageDispatchEvent';

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function parseMessageDispatchEvent(value: unknown): MessageDispatchEvent {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Kafka message must be a JSON object');
  }

  const event = value as Record<string, unknown>;

  if (typeof event.event_id !== 'string' || !UUID_PATTERN.test(event.event_id)) {
    throw new Error('event_id must be a valid UUID');
  }

  if (typeof event.client_id !== 'string' || !UUID_PATTERN.test(event.client_id)) {
    throw new Error('client_id must be a valid UUID');
  }

  if (typeof event.event_type !== 'string' || event.event_type.trim() === '') {
    throw new Error('event_type must be a non-empty string');
  }

  if (!event.event_payload || typeof event.event_payload !== 'object' || Array.isArray(event.event_payload)) {
    throw new Error('event_payload must be a JSON object');
  }

  if (!Object.values(DispatchSource).includes(event.dispatch_source as DispatchSource)) {
    throw new Error('dispatch_source is invalid');
  }

  if (typeof event.timestamp !== 'string' || Number.isNaN(Date.parse(event.timestamp))) {
    throw new Error('timestamp must be a valid ISO date');
  }

  return event as unknown as MessageDispatchEvent;
}
