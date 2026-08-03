import assert from 'node:assert/strict';
import test from 'node:test';
import { AxiosInstance } from 'axios';

import { WebhookSenderHttpAdapter } from '@/infrastructure/http/webhook/webhookSenderHttpAdapter';

const targetValidator = {
  validate: (url: string) => url,
};

const request = {
  url: 'https://example.com/webhook',
  method: 'POST',
  payload: { amount: 100 },
  headers: { 'X-Notification-Event-Id': 'notification-id' },
};

test('returns a 4xx response without retrying it', async () => {
  let requestCount = 0;
  let requestConfig: Record<string, unknown> | undefined;
  const responseBody = { error: 'invalid payload' };
  const httpClient = {
    request: async (config: Record<string, unknown>) => {
      requestCount++;
      requestConfig = config;
      return { status: 422, data: responseBody };
    },
  } as AxiosInstance;
  const sender = new WebhookSenderHttpAdapter(
    1_000,
    3,
    0,
    httpClient,
    targetValidator
  );

  const response = await sender.send(
    request.url,
    request.method,
    request.payload,
    request.headers
  );

  assert.equal(requestCount, 1);
  assert.equal(requestConfig?.maxRedirects, 0);
  assert.equal(requestConfig?.proxy, false);
  assert.deepEqual(response, {
    statusCode: 422,
    body: responseBody,
  });
});

test('continues retrying 5xx responses up to the configured limit', async () => {
  let requestCount = 0;
  const httpClient = {
    request: async () => {
      requestCount++;
      return { status: 503, data: { error: 'unavailable' } };
    },
  } as AxiosInstance;
  const sender = new WebhookSenderHttpAdapter(
    1_000,
    2,
    0,
    httpClient,
    targetValidator
  );

  await assert.rejects(
    sender.send(
      request.url,
      request.method,
      request.payload,
      request.headers
    ),
    { message: 'Webhook server error 503' }
  );
  assert.equal(requestCount, 3);
});

test('does not follow or retry redirect responses', async () => {
  let requestCount = 0;
  const httpClient = {
    request: async () => {
      requestCount++;
      return {
        status: 302,
        data: 'redirect',
        headers: { location: 'http://127.0.0.1/admin' },
      };
    },
  } as AxiosInstance;
  const sender = new WebhookSenderHttpAdapter(
    1_000,
    3,
    0,
    httpClient,
    targetValidator
  );

  const response = await sender.send(
    request.url,
    request.method,
    request.payload,
    request.headers
  );

  assert.equal(requestCount, 1);
  assert.equal(response.statusCode, 302);
});
