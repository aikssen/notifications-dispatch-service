import { DispatchSource } from '@/domain/value-objects/dispatchSource';
import { DeliveryStatus } from '@/domain/value-objects/deliveryStatus';

export class NotificationAttempt {
    constructor(
        public readonly id: string,
        public readonly notificationEventId: string,
        public readonly attemptNumber: number,
        public readonly dispatchSource: DispatchSource,
        public status: DeliveryStatus,
        public readonly webhookUrl: string,
        public readonly requestMethod: string,
        public readonly requestPayload: object,
        public responseStatus?: number,
        public responseBody?: unknown,
        public errorMessage?: string,
        public readonly attemptedAt: Date = new Date()
    ) { }

    markSuccess(status: number, body: any) {
        this.status = DeliveryStatus.SUCCESS;
        this.responseStatus = status;
        this.responseBody = body;
    }

    markFailure(status?: number, body?: any, message?: string) {
        this.status = DeliveryStatus.FAILED;
        this.responseStatus = status;
        this.responseBody = body;
        this.errorMessage = message;
    }
}