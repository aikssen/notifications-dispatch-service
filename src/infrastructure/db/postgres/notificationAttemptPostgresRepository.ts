import { Pool } from 'pg';

import { NotificationAttemptRepository } from '@/domain/repositories/notificationAttemptRepository';
import { NotificationAttempt } from '@/domain/entities/notificationAttempt';

export class NotificationAttemptPostgresRepository
  implements NotificationAttemptRepository {

  constructor(private readonly pool: Pool) {}

  // used as counter for the retry mechasim and max retry strategy
  async getNextAttemptNumber(notificationEventId: string): Promise<number> {
    const result = await this.pool.query(
      `
      SELECT COALESCE(MAX(attempt_number), 0) + 1 AS next_attempt
      FROM notification_attempts
      WHERE notification_event_id = $1
      `,
      [notificationEventId]
    );

    return Number(result.rows[0].next_attempt);
  }

  // save an attempt - webhook call execution
  async save(attempt: NotificationAttempt): Promise<void> {
    await this.pool.query(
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
        attempt.attemptNumber,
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