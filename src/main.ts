import dotenv from 'dotenv';
dotenv.config();

import { Pool } from 'pg';
import { Kafka } from 'kafkajs';
import { logger } from '@/infrastructure/logging/logger';
import { logBanner } from '@/infrastructure/logging/logBanner';

// Repositories
import { NotificationEventPostgresRepository } from '@/infrastructure/db/postgres/notificationEventPostgresRepository';
import { NotificationAttemptPostgresRepository } from '@/infrastructure/db/postgres/notificationAttemptPostgresRepository';

// Adapters
import { SubscriptionResolverHttpAdapter } from '@/infrastructure/http/subscriptions/subscriptionResolverHttpAdapter';
import { WebhookSenderHttpAdapter } from './infrastructure/http/webhook/webhookSenderHttpAdapter';
import { WebhookTargetValidator } from '@/infrastructure/http/webhook/webhookTargetValidator';

// Use cases
import { DispatchNotification } from '@/application/use-cases/dispatchNotification';
import { IngestNotificationEvent } from '@/application/use-cases/ingestNotificationEvent';
import { ProcessIncomingNotificationEvent } from '@/application/use-cases/processIncomingNotificationEvent';

// DTO
import { KafkaConsumerAdapter } from '@/infrastructure/messaging/kafkaConsumerAdapter';


// ------------------------------------------------------------------
// Startup logs
// ------------------------------------------------------------------

logger.info(logBanner('STARTING DISPATCH SERVICE'));
logger.debug(`SUBSCRIPTIONS_BASE_URL=${process.env.SUBSCRIPTIONS_BASE_URL}`);
logger.debug(`KAFKA_BROKERS=${process.env.KAFKA_BROKERS}`);
logger.debug(`KAFKA_TOPIC=${process.env.KAFKA_TOPIC}`);
logger.debug(`KAFKA_GROUP_ID=${process.env.KAFKA_GROUP_ID}`);


// ------------------------------------------------------------------
// Env validation (FAIL FAST)
// ------------------------------------------------------------------

const {
  DATABASE_URL,
  SUBSCRIPTIONS_BASE_URL,
  KAFKA_BROKERS,
  KAFKA_TOPIC,
  KAFKA_GROUP_ID,
  KAFKA_CLIENT_ID,
} = process.env;

if (!DATABASE_URL) throw new Error('DATABASE_URL is not defined');
if (!SUBSCRIPTIONS_BASE_URL) throw new Error('SUBSCRIPTIONS_BASE_URL is not defined');
if (!KAFKA_BROKERS) throw new Error('KAFKA_BROKERS is not defined');
if (!KAFKA_TOPIC) throw new Error('KAFKA_TOPIC is not defined');
if (!KAFKA_GROUP_ID) throw new Error('KAFKA_GROUP_ID is not defined');


// ------------------------------------------------------------------
// Infrastructure setup
// ------------------------------------------------------------------

// init postgres adapter
const postgresPool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const eventRepository = new NotificationEventPostgresRepository(postgresPool);
const attemptRepository = new NotificationAttemptPostgresRepository(postgresPool);

// init susbscriber adapter - will validate events client for dispatch notification
const subscriptionResolver = new SubscriptionResolverHttpAdapter(
  process.env.SUBSCRIPTIONS_BASE_URL!,
  Number(process.env.SUBSCRIPTIONS_TIMEOUT_MS ?? 3000)
);

// init webhook configuration
const webhookSender = new WebhookSenderHttpAdapter(
  Number(process.env.WEBHOOK_TIMEOUT_MS ?? 5000),
  Number(process.env.WEBHOOK_MAX_RETRIES ?? 3),
  Number(process.env.WEBHOOK_RETRY_DELAY_MS ?? 500),
  undefined,
  new WebhookTargetValidator({
    allowedHosts: process.env.WEBHOOK_ALLOWED_HOSTS
      ?.split(',')
      .map(host => host.trim())
      .filter(Boolean),
    allowUnsafeTargets:
      process.env.NODE_ENV !== 'production' &&
      process.env.WEBHOOK_ALLOW_UNSAFE_TARGETS === 'true',
  })
);

// ------------------------------------------------------------------
// Application wiring
// ------------------------------------------------------------------

// inject dependecies to dispatcher
// dispatch will send a notification to a registered wehbook
const dispatchNotification = new DispatchNotification(
  eventRepository, // DB
  attemptRepository, // DB
  subscriptionResolver, // HTTP
  webhookSender // HTTP
);

// inject dependencies to kafka handler
const ingestNotificationEvent = new IngestNotificationEvent(
  eventRepository // DB
);


const processIncomingNotificationEvent =
  new ProcessIncomingNotificationEvent(
    ingestNotificationEvent,
    dispatchNotification
  );

// ------------------------------------------------------------------
// Kafka setup
// ------------------------------------------------------------------

const kafka = new Kafka({
  clientId: KAFKA_CLIENT_ID ?? 'notifications-dispatch-service',
  brokers: KAFKA_BROKERS.split(','),
});

const consumer = kafka.consumer({
  groupId: KAFKA_GROUP_ID,
});

const kafkaConsumerAdapter = new KafkaConsumerAdapter(
  consumer,
  processIncomingNotificationEvent
);

// ------------------------------------------------------------------
// Bootstrap
// ------------------------------------------------------------------

async function bootstrap() {
  logger.info(logBanner('Notification Dispatch Worker started'));

  await kafkaConsumerAdapter.start(process.env.KAFKA_TOPIC!);
}

let shuttingDown = false;

async function shutdown(signal: NodeJS.Signals): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;

  logger.info(`Received ${signal}, shutting down`);

  let exitCode = 0;

  try {
    await kafkaConsumerAdapter.stop();
  } catch (error) {
    exitCode = 1;
    logger.error('Failed to disconnect Kafka consumer', { error });
  }

  try {
    await postgresPool.end();
  } catch (error) {
    exitCode = 1;
    logger.error('Failed to close PostgreSQL pool', { error });
  }

  if (exitCode === 0) {
    logger.info('Dispatch service stopped');
  }

  process.exitCode = exitCode;
}

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    void shutdown(signal);
  });
}

bootstrap().catch(err => {
  console.error('Fatal error', err);
  process.exit(1);
});
