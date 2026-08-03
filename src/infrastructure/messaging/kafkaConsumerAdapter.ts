import type { Consumer, EachMessagePayload } from 'kafkajs';

import { logger } from "@/infrastructure/logging/logger";
import { logBanner } from "@/infrastructure/logging/logBanner";

import { MessageDispatchEvent } from "@/application/dto/messageDispatchEvent";
import { parseMessageDispatchEvent } from '@/application/dto/parseMessageDispatchEvent';
import { ProcessIncomingNotificationEvent } from '@/application/use-cases/processIncomingNotificationEvent';

export class KafkaConsumerAdapter {
    constructor(
        private readonly consumer: Consumer,
        private readonly processIncomingEvent: ProcessIncomingNotificationEvent
    ) { }

    async start(topic: string) {
        // connect
        await this.consumer.connect();
        logger.info(logBanner('Kafka consumer connected'));

        // subscribe
        await this.consumer.subscribe({
            topic,
            fromBeginning: false,
        });
        logger.info(logBanner(`Subscribed to topic ${topic}`));

        await this.consumer.run({
            eachMessage: async ({ message }: EachMessagePayload) => {
                if (!message.value) {
                    logger.warn('⚠️ Received empty Kafka message');
                    return;
                }

                try {
                    // parse raw event into a NotificationEvent
                    const payload: MessageDispatchEvent = parseMessageDispatchEvent(
                        JSON.parse(message.value.toString())
                    );

                    logger.info('📥 Kafka message received', {
                        eventId: payload.event_id,
                        clientId: payload.client_id,
                        eventType: payload.event_type,
                        dispatchSource: payload.dispatch_source,
                    });

                    await this.processIncomingEvent.execute(payload);
                } catch (error) {
                    logger.error('❌ Failed to process Kafka message', {
                        error,
                        rawMessage: message.value.toString(),
                    });
                    throw error;
                }
            },
        });
    }

    async stop(): Promise<void> {
        await this.consumer.disconnect();
    }
}
