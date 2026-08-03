import assert from 'node:assert/strict';
import test from 'node:test';
import type { Consumer, EachMessagePayload } from 'kafkajs';

import { KafkaConsumerAdapter } from '@/infrastructure/messaging/kafkaConsumerAdapter';
import type { ProcessIncomingNotificationEvent } from '@/application/use-cases/processIncomingNotificationEvent';

test('propagates message processing errors to KafkaJS', async () => {
  const processingError = new Error('database unavailable');
  let subscribedTopic: string | undefined;
  let disconnected = false;
  let eachMessage:
    | ((payload: EachMessagePayload) => Promise<void>)
    | undefined;
  const consumer = {
    connect: async () => undefined,
    subscribe: async ({ topic }: { topic: string }) => {
      subscribedTopic = topic;
    },
    run: async (config: { eachMessage: typeof eachMessage }) => {
      eachMessage = config.eachMessage;
    },
    disconnect: async () => {
      disconnected = true;
    },
  } as unknown as Consumer;
  const processIncomingEvent = {
    execute: async () => {
      throw processingError;
    },
  } as unknown as ProcessIncomingNotificationEvent;
  const adapter = new KafkaConsumerAdapter(consumer, processIncomingEvent);

  await adapter.start('notifications.dispatch');

  assert.equal(subscribedTopic, 'notifications.dispatch');
  assert.ok(eachMessage);
  await assert.rejects(
    eachMessage({
      topic: 'notifications.dispatch',
      partition: 0,
      message: {
        key: null,
        value: Buffer.from(
          JSON.stringify({
            event_id: '593bb5af-6ffd-4b09-a61d-456835235ed8',
            client_id: 'd11a7925-0287-4495-9876-5b3d02056141',
            event_type: 'payment.created',
            event_payload: { amount: 100 },
            dispatch_source: 'SYSTEM',
            timestamp: '2026-08-03T12:00:00.000Z',
          })
        ),
        timestamp: '0',
        attributes: 0,
        offset: '1',
        headers: {},
      },
      heartbeat: async () => undefined,
      pause: () => () => undefined,
    }),
    error => error === processingError
  );

  await adapter.stop();
  assert.equal(disconnected, true);
});
