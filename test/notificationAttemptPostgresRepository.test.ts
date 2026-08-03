import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pool } from 'pg';

import { NotificationAttempt } from '@/domain/entities/notificationAttempt';
import { DeliveryStatus } from '@/domain/value-objects/deliveryStatus';
import { DispatchSource } from '@/domain/value-objects/dispatchSource';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';
import { NotificationAttemptPostgresRepository } from '@/infrastructure/db/postgres/notificationAttemptPostgresRepository';

function createAttempt(): NotificationAttempt {
  return new NotificationAttempt(
    '84df47d9-97b0-4121-8d9b-b71ca8e73292',
    '8d72a2c3-a17a-453c-bdee-4b4cc8746974',
    null,
    DispatchSource.SYSTEM,
    DeliveryStatus.SUCCESS,
    'https://example.com/webhook',
    'POST',
    { amount: 100 },
    200,
    { accepted: true }
  );
}

test('locks the event and assigns attempt_number inside one transaction', async () => {
  const queries: Array<{ text: string; values?: unknown[] }> = [];
  let released = false;
  const client = {
    query: async (text: string, values?: unknown[]) => {
      queries.push({ text, values });

      if (text.includes('MAX(attempt_number)')) {
        return { rows: [{ next_attempt: 2 }] };
      }

      return { rows: [] };
    },
    release: () => {
      released = true;
    },
  };
  const pool = {
    connect: async () => client,
  } as unknown as Pool;
  const repository = new NotificationAttemptPostgresRepository(pool);
  const attempt = createAttempt();

  await repository.saveWithEventState(
    attempt,
    NotificationEventState.DELIVERED
  );

  assert.equal(queries[0].text, 'BEGIN');
  assert.match(queries[1].text, /FOR UPDATE/);
  assert.match(queries[2].text, /MAX\(attempt_number\)/);
  assert.match(queries[3].text, /INSERT INTO notification_attempts/);
  assert.equal(queries[3].values?.[2], 2);
  assert.match(queries[4].text, /UPDATE notification_events/);
  assert.deepEqual(queries[4].values, [
    attempt.notificationEventId,
    NotificationEventState.DELIVERED,
  ]);
  assert.equal(queries[5].text, 'COMMIT');
  assert.equal(attempt.attemptNumber, 2);
  assert.equal(released, true);
});

test('rolls back and releases the client when persistence fails', async () => {
  const queries: string[] = [];
  let released = false;
  const persistenceError = new Error('insert failed');
  const client = {
    query: async (text: string) => {
      queries.push(text);

      if (text.includes('MAX(attempt_number)')) {
        return { rows: [{ next_attempt: 1 }] };
      }

      if (text.includes('UPDATE notification_events')) {
        throw persistenceError;
      }

      return { rows: [] };
    },
    release: () => {
      released = true;
    },
  };
  const pool = {
    connect: async () => client,
  } as unknown as Pool;
  const repository = new NotificationAttemptPostgresRepository(pool);
  const attempt = createAttempt();

  await assert.rejects(
    repository.saveWithEventState(attempt, NotificationEventState.DELIVERED),
    error => error === persistenceError
  );

  assert.equal(queries.at(-1), 'ROLLBACK');
  assert.equal(attempt.attemptNumber, null);
  assert.equal(released, true);
});
