import assert from 'node:assert/strict';
import test from 'node:test';

import { DispatchNotification } from '@/application/use-cases/dispatchNotification';
import { WebhookSenderPort } from '@/application/ports/webhookSenderPort';
import { NotificationAttempt } from '@/domain/entities/notificationAttempt';
import { NotificationEvent } from '@/domain/entities/notificationEvent';
import { NotificationAttemptRepository } from '@/domain/repositories/notificationAttemptRepository';
import { NotificationEventRepository } from '@/domain/repositories/notificationEventRepository';
import { DispatchSource } from '@/domain/value-objects/dispatchSource';
import { NotificationEventState } from '@/domain/value-objects/notificationEventState';

const event = new NotificationEvent(
  '8d72a2c3-a17a-453c-bdee-4b4cc8746974',
  '593bb5af-6ffd-4b09-a61d-456835235ed8',
  'd11a7925-0287-4495-9876-5b3d02056141',
  'payment.created',
  { amount: 100 }
);

function createUseCase(
  webhookSender: WebhookSenderPort,
  expectedStatus = 200,
  hasSubscription = true
) {
  const savedAttempts: NotificationAttempt[] = [];
  const stateUpdates: NotificationEventState[] = [];

  const eventRepository: NotificationEventRepository = {
    save: async () => undefined,
    findByEventId: async () => event,
    updateState: async (_eventId, state) => {
      stateUpdates.push(state);
    },
  };

  const attemptRepository: NotificationAttemptRepository = {
    saveWithEventState: async (attempt, eventState) => {
      attempt.assignAttemptNumber(savedAttempts.length + 1);
      savedAttempts.push(attempt);
      stateUpdates.push(eventState);
    },
    findByNotificationEventId: async () => [],
    countByNotificationEventId: async () => 0,
  };

  const useCase = new DispatchNotification(
    eventRepository,
    attemptRepository,
    {
      resolve: async () =>
        hasSubscription
          ? {
              webhookUrl: 'https://example.com/webhook',
              httpMethod: 'POST',
              expectedStatus,
            }
          : null,
    },
    webhookSender
  );

  return { useCase, savedAttempts, stateUpdates };
}

test('marks the event as FAILED when the webhook exhausts its retries', async () => {
  const { useCase, savedAttempts, stateUpdates } = createUseCase({
    send: async () => {
      const error = new Error('Webhook failed after max retries') as Error & {
        body: unknown;
      };
      error.body = { error: 'unavailable' };
      throw error;
    },
  });

  await useCase.execute({
    notificationEventId: event.eventId,
    dispatchSource: DispatchSource.SYSTEM,
  });

  assert.equal(savedAttempts.length, 1);
  assert.equal(savedAttempts[0].status, 'FAILED');
  assert.deepEqual(savedAttempts[0].responseBody, { error: 'unavailable' });
  assert.deepEqual(stateUpdates, [NotificationEventState.FAILED]);
});

test('marks the event as FAILED for a non-success HTTP response', async () => {
  const { useCase, stateUpdates } = createUseCase({
    send: async () => ({ statusCode: 500, body: { error: 'unavailable' } }),
  });

  await useCase.execute({
    notificationEventId: event.eventId,
    dispatchSource: DispatchSource.SYSTEM,
  });

  assert.deepEqual(stateUpdates, [NotificationEventState.FAILED]);
});

test('marks the event as DELIVERED when the response matches expectedStatus', async () => {
  const { useCase, savedAttempts, stateUpdates } = createUseCase(
    {
      send: async () => ({ statusCode: 201, body: { accepted: true } }),
    },
    201
  );

  await useCase.execute({
    notificationEventId: event.eventId,
    dispatchSource: DispatchSource.SYSTEM,
  });

  assert.equal(savedAttempts[0].status, 'SUCCESS');
  assert.equal(savedAttempts[0].errorMessage, undefined);
  assert.deepEqual(stateUpdates, [NotificationEventState.DELIVERED]);
});

test('marks the event as FAILED when a 2xx response differs from expectedStatus', async () => {
  const { useCase, savedAttempts, stateUpdates } = createUseCase(
    {
      send: async () => ({ statusCode: 201, body: { accepted: true } }),
    },
    200
  );

  await useCase.execute({
    notificationEventId: event.eventId,
    dispatchSource: DispatchSource.SYSTEM,
  });

  assert.equal(savedAttempts[0].status, 'FAILED');
  assert.equal(savedAttempts[0].responseStatus, 201);
  assert.equal(
    savedAttempts[0].errorMessage,
    'Unexpected HTTP status: expected 200, received 201'
  );
  assert.deepEqual(stateUpdates, [NotificationEventState.FAILED]);
});

test('marks the event as FAILED when no subscription exists', async () => {
  const { useCase, savedAttempts, stateUpdates } = createUseCase(
    { send: async () => ({ statusCode: 200, body: {} }) },
    200,
    false
  );

  await useCase.execute({
    notificationEventId: event.eventId,
    dispatchSource: DispatchSource.SYSTEM,
  });

  assert.equal(savedAttempts.length, 0);
  assert.deepEqual(stateUpdates, [NotificationEventState.FAILED]);
});
