import dotenv from 'dotenv';
dotenv.config();

import { Pool } from 'pg';
import { Kafka } from 'kafkajs';
import { logger } from '@/infrastructure/logging/logger';
import { logBanner } from '@/infrastructure/logging/logBanner';

// Repositories
import { NotificationEventPostgresRepository } from './infrastructure/db/postgres/notificationEventPostgresRepository';
import { NotificationAttemptPostgresRepository } from './infrastructure/db/postgres/notificationAttemptPostgresRepository';

// Adapters
import { SubscriptionResolverHttpAdapter } from './infrastructure/http/subscriptions/subscriptionResolverHttpAdapter';
import { WebhookSenderHttpAdapter } from './infrastructure/http/webhook/webhookSenderHttpAdapter';

// Use cases
import { DispatchNotification } from './application/use-cases/dispatchNotification';
import { HandleMessageDispatchEvent } from './application/use-cases/handleMessageDispatchEvent';

// DTO
import { MessageDispatchEvent } from './application/dto/messageDispatchEvent';


// ------------------------------------------------------------------
// Startup logs
// ------------------------------------------------------------------

logger.info(logBanner('STARTING DISPATCH SERVICE'));
logger.debug(`SUBSCRIPTIONS_BASE_URL=${process.env.SUBSCRIPTIONS_BASE_URL}`);
logger.debug(`DATABASE_URL=${process.env.DATABASE_URL}`);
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
  Number(process.env.HTTP_TIMEOUT_MS ?? 5000)
);

// ------------------------------------------------------------------
// Application wiring
// ------------------------------------------------------------------

// inject dependecies to dispatcher
const dispatchNotification = new DispatchNotification(
  eventRepository, // DB
  attemptRepository, // DB
  subscriptionResolver, // HTTP
  webhookSender // HTTP
);

// inject dependencies to kafka handler
const handleKafkaDispatchEvent = new HandleMessageDispatchEvent(
  eventRepository,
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


// ------------------------------------------------------------------
// Bootstrap (Kafka consumer placeholder)
// ------------------------------------------------------------------

async function bootstrap() {
  logger.info(logBanner('Notification Dispatch Worker started'));

  await consumer.connect();
  logger.info(logBanner('Kafka consumer connected'));

  await consumer.subscribe({
    topic: process.env.KAFKA_TOPIC!,
    fromBeginning: false,
  });

  logger.info(logBanner(`Subscribed to topic ${process.env.KAFKA_TOPIC}`));

  await consumer.run({
    eachMessage: async ({ message }) => {
      if (!message.value) {
        logger.warn('⚠️ Received empty Kafka message');
        return;
      }

      try {
        const payload: MessageDispatchEvent = JSON.parse(
          message.value.toString()
        );

        logger.info('📥 Kafka message received', {
          eventId: payload.event_id,
          clientId: payload.client_id,
          eventType: payload.event_type,
          dispatchSource: payload.dispatch_source,
        });

        await handleKafkaDispatchEvent.execute(payload);
      } catch (error) {
        logger.error('❌ Failed to process Kafka message', {
          error,
          rawMessage: message.value.toString(),
        });
      }
    },
  });
}

bootstrap().catch(err => {
  console.error('❌ Fatal error', err);
  process.exit(1);
});