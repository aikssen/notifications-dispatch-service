import { Pool } from 'pg';

import { NotificationEventRepository } from '@/domain/repositories/notificationEventRepository';
import { NotificationEvent } from '@/domain/entities/notificationEvent';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';
import { logger } from '@/infrastructure/logging/logger';

export class NotificationEventPostgresRepository
  implements NotificationEventRepository {

  constructor(private readonly pool: Pool) { }

  // save event into 'notification_events'
  async save(event: NotificationEvent): Promise<void> {
    const query = `
      INSERT INTO notification_events (
        id,
        event_id,
        client_id,
        event_type,
        event_payload,
        state,
        created_at,
        updated_at
      ) VALUES (
        $1, $2, $3, $4, $5, $6, now(), now()
      )
      ON CONFLICT (event_id) DO NOTHING
    `;

    await this.pool.query(query, [
      event.id,
      event.eventId,
      event.clientId,
      event.eventType,
      event.eventPayload,
      event.state,
    ]);
  }

  // find a notification by event_id
  async findByEventId(id: string): Promise<NotificationEvent | null> {
    const query = `
      SELECT
        id,
        event_id,
        client_id,
        event_type,
        event_payload,
        state,
        created_at,
        updated_at
      FROM notification_events
      WHERE event_id = $1
      LIMIT 1
    `;

    const result = await this.pool.query(query, [id]);

    if (result.rowCount === 0) {
      return null;
    }

    const row = result.rows[0];

    return new NotificationEvent(
      row.id,
      row.event_id,
      row.client_id,
      row.event_type,
      row.event_payload,
      row.state,
      row.created_at,
      row.updated_at
    );
  }

  // update the state of a notification
  // this will display when a notification was send correctly or if it's in failed or retry process
  async updateState(
    id: string,
    state: NotificationEventState
  ): Promise<void> {
    const query = `
      UPDATE notification_events
      SET
        state = $2,
        updated_at = now()
      WHERE id = $1
    `;

    await this.pool.query(query, [id, state]);
  }
}