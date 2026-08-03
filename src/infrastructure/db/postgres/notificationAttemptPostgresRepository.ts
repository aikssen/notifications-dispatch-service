import { Pool } from 'pg';

import { NotificationAttemptRepository } from '@/domain/repositories/notificationAttemptRepository';
import { NotificationAttempt } from '@/domain/entities/notificationAttempt';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';

export class NotificationAttemptPostgresRepository
  implements NotificationAttemptRepository {

  constructor(private readonly pool: Pool) {}

  // Serializes attempt numbering per event and persists the attempt atomically.
  async saveWithEventState(
    attempt: NotificationAttempt,
    eventState: NotificationEventState
  ): Promise<void> {
    const client = await this.pool.connect();

    try {
      await client.query('BEGIN');
      await client.query(
        `
        SELECT id
        FROM notification_events
        WHERE id = $1
        FOR UPDATE
        `,
        [attempt.notificationEventId]
      );

      const result = await client.query(
        `
        SELECT COALESCE(MAX(attempt_number), 0) + 1 AS next_attempt
        FROM notification_attempts
        WHERE notification_event_id = $1
        `,
        [attempt.notificationEventId]
      );
      const attemptNumber = Number(result.rows[0].next_attempt);

      await client.query(
        `
        INSERT INTO notification_attempts (
          id,
          notification_event_id,
          attempt_number,
          dispatch_source,
          status,
          webhook_url,
          request_method,
          request_payload,
          response_status,
          response_body,
          error_message,
          attempted_at
        ) VALUES (
          $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12
        )
        `,
        [
          attempt.id,
          attempt.notificationEventId,
          attemptNumber,
          attempt.dispatchSource,
          attempt.status,
          attempt.webhookUrl,
          attempt.requestMethod,
          attempt.requestPayload,
          attempt.responseStatus ?? null,
          attempt.responseBody ?? null,
          attempt.errorMessage ?? null,
          attempt.attemptedAt,
        ]
      );

      await client.query(
        `
        UPDATE notification_events
        SET state = $2, updated_at = now()
        WHERE id = $1
        `,
        [attempt.notificationEventId, eventState]
      );

      await client.query('COMMIT');
      attempt.assignAttemptNumber(attemptNumber);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  // get atempt by id
  async findByNotificationEventId(
    notificationEventId: string
  ): Promise<NotificationAttempt[]> {
    const result = await this.pool.query(
      `
      SELECT *
      FROM notification_attempts
      WHERE notification_event_id = $1
      ORDER BY attempt_number ASC
      `,
      [notificationEventId]
    );

    return result.rows.map(
      row =>
        new NotificationAttempt(
          row.id,
          row.notification_event_id,
          row.attempt_number,
          row.dispatch_source,
          row.status,
          row.webhook_url,
          row.request_method,
          row.request_payload,
          row.response_status ?? undefined,
          row.response_body ?? undefined,
          row.error_message ?? undefined
        )
    );
  }

  // get the total of atempts by event
  async countByNotificationEventId(
    notificationEventId: string
  ): Promise<number> {
    const result = await this.pool.query(
      `
      SELECT COUNT(*) AS count
      FROM notification_attempts
      WHERE notification_event_id = $1
      `,
      [notificationEventId]
    );

    return Number(result.rows[0].count);
  }
}
