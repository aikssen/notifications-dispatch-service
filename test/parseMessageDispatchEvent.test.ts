import assert from 'node:assert/strict';
import test from 'node:test';

import { parseMessageDispatchEvent } from '@/application/dto/parseMessageDispatchEvent';

const validMessage = {
  event_id: '593bb5af-6ffd-4b09-a61d-456835235ed8',
  client_id: 'd11a7925-0287-4495-9876-5b3d02056141',
  event_type: 'payment.created',
  event_payload: { amount: 100 },
  dispatch_source: 'SYSTEM',
  timestamp: '2026-08-03T12:00:00.000Z',
};

test('accepts a valid dispatch event', () => {
  assert.deepEqual(parseMessageDispatchEvent(validMessage), validMessage);
});

for (const [field, value] of [
  ['event_id', 'EVT001'],
  ['client_id', 'CLIENT001'],
  ['event_type', ''],
  ['event_payload', []],
  ['dispatch_source', 'UNKNOWN'],
  ['timestamp', 'not-a-date'],
] as const) {
  test(`rejects an invalid ${field}`, () => {
    assert.throws(() =>
      parseMessageDispatchEvent({ ...validMessage, [field]: value })
    );
  });
}
