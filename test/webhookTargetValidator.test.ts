import assert from 'node:assert/strict';
import test from 'node:test';

import { WebhookTargetValidator } from '@/infrastructure/http/webhook/webhookTargetValidator';

test('requires HTTPS for webhook targets', () => {
  const validator = new WebhookTargetValidator({
    allowedHosts: ['example.com'],
  });

  assert.throws(
    () => validator.validate('http://example.com/webhook'),
    { message: 'Webhook URL must use HTTPS' }
  );
});

test('rejects credentials embedded in webhook URLs', () => {
  const validator = new WebhookTargetValidator({
    allowedHosts: ['example.com'],
  });

  assert.throws(
    () => validator.validate('https://user:password@example.com/webhook'),
    { message: 'Webhook URL must not contain credentials' }
  );
});

test('rejects literal IP addresses and localhost', () => {
  const validator = new WebhookTargetValidator({
    allowedHosts: ['127.0.0.1', 'localhost'],
  });

  for (const url of [
    'https://127.0.0.1/webhook',
    'https://[::1]/webhook',
    'https://localhost/webhook',
  ]) {
    assert.throws(() => validator.validate(url), {
      message: 'Webhook host must be a DNS hostname',
    });
  }
});

test('requires a hostname allowlist in secure mode', () => {
  const validator = new WebhookTargetValidator();

  assert.throws(
    () => validator.validate('https://example.com/webhook'),
    { message: 'Webhook host allowlist is required' }
  );
});

test('accepts only exact hostnames from the allowlist', () => {
  const validator = new WebhookTargetValidator({
    allowedHosts: ['webhooks.example.com'],
  });

  const target = validator.validate(
    'https://webhooks.example.com/notifications'
  );

  assert.equal(target, 'https://webhooks.example.com/notifications');
  assert.throws(
    () => validator.validate('https://other.example.com/notifications'),
    { message: 'Webhook host is not allowed' }
  );
});

test('allows private HTTP targets only through the explicit development escape hatch', () => {
  const validator = new WebhookTargetValidator({
    allowUnsafeTargets: true,
  });

  const target = validator.validate(
    'http://localhost:3001/subscriptions/webhook'
  );

  assert.equal(
    target,
    'http://localhost:3001/subscriptions/webhook'
  );
});
