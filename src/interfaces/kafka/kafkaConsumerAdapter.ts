// import { ProcessNotificationEvent } from '../../application/use-cases/processNotificationEvent';

// export class KafkaConsumerAdapter {
//   constructor(
//     private readonly processor: ProcessNotificationEvent
//   ) { }

//   async start() {
//     console.log('Kafka consumer started (mock)');

//     // Simulación de evento
//     setTimeout(async () => {
//       await this.processor.execute({
//         event_type: 'payment.succeed',
//         client_id: 'demo'
//       });
//     }, 3000);
//   }
// }