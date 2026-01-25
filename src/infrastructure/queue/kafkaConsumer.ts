// import { Kafka } from 'kafkajs';

// import { HandleMessageDispatchEvent } from '../../application/use-cases/handleMessageDispatchEvent';

// export class KafkaNotificationConsumer {
//   constructor(
//     private readonly handler: HandleMessageDispatchEvent
//   ) {}

//   async start() {
//     const kafka = new Kafka({
//       clientId: process.env.KAFKA_CLIENT_ID!,
//       brokers: process.env.KAFKA_BROKERS!.split(',')
//     });

//     const consumer = kafka.consumer({
//       groupId: process.env.KAFKA_GROUP_ID!
//     });

//     await consumer.connect();
//     await consumer.subscribe({
//       topic: process.env.KAFKA_TOPIC_NOTIFICATIONS_DISPATCH!,
//       fromBeginning: false
//     });

//     await consumer.run({
//       eachMessage: async ({ message }) => {
//         const payload = JSON.parse(
//           message.value!.toString()
//         );

//         await this.handler.execute(payload);
//       }
//     });
//   }
// }