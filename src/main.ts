import { Pool } from 'pg';
import dotenv from 'dotenv';
import { logger } from './infrastructure/logging/logger';

// import 'dotenv/config';

// Repositories
import { NotificationEventPostgresRepository } from './infrastructure/db/postgres/notificationEventPostgresRepository';
import { NotificationAttemptPostgresRepository } from './infrastructure/db/postgres/notificationAttemptPostgresRepository';

// Adapters
import { SubscriptionResolverHttpAdapter } from './infrastructure/http/subscriptions/subscriptionResolverHttpAdapter';
import { WebhookSenderHttpAdapter } from './infrastructure/http/webhook/webhookSenderHttpAdapter';

// Use cases
import { DispatchNotification } from './application/use-cases/dispatchNotification';
import { HandleMessageDispatchEvent } from './application/use-cases/handleMessageDispatchEvent';

// Kafka (temporal / stub)
import { MessageDispatchEvent } from './application/dto/messageDispatchEvent';
import { DispatchSource } from './domain/value-objects/dispatchSource';


dotenv.config();


logger.info('🚀 Notifications Dispatch Service started');


// ------------------------------------------------------------------
// Infrastructure setup
// ------------------------------------------------------------------

const postgresPool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const eventRepository = new NotificationEventPostgresRepository(postgresPool);
const attemptRepository = new NotificationAttemptPostgresRepository(postgresPool);

const subscriptionResolver = new SubscriptionResolverHttpAdapter(
  process.env.SUBSCRIPTIONS_BASE_URL!,
  Number(process.env.SUBSCRIPTIONS_TIMEOUT_MS ?? 3000)
);

const webhookSender = new WebhookSenderHttpAdapter(
  Number(process.env.HTTP_TIMEOUT_MS ?? 5000)
);

// ------------------------------------------------------------------
// Application wiring
// ------------------------------------------------------------------

const dispatchNotification = new DispatchNotification(
  eventRepository,
  attemptRepository,
  subscriptionResolver,
  webhookSender
);

const handleKafkaDispatchEvent = new HandleMessageDispatchEvent(
  eventRepository,
  dispatchNotification
);

// ------------------------------------------------------------------
// Bootstrap (Kafka consumer placeholder)
// ------------------------------------------------------------------

async function bootstrap() {
  console.log('🚀 Notification Dispatch Worker started');

  /**
   * TESTING
   */
  const mockKafkaEvent: MessageDispatchEvent = {
    event_id: 'EVT001',
    notification_event_id: 'NOTIF001',
    client_id: 'CLIENT001',
    event_type: 'credit_card_payment',
    event_payload: {
      content: 'Credit card payment received for $150.00'
    },
    dispatch_source: DispatchSource.SYSTEM,
    timestamp: new Date().toISOString()
  };

  await handleKafkaDispatchEvent.execute(mockKafkaEvent);
}

bootstrap().catch(err => {
  console.error('❌ Fatal error', err);
  process.exit(1);
});