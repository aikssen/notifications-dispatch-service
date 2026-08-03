# Notifications Dispatch Service

## Overview

The **Notifications Dispatch Service** is a backend worker responsible for delivering event-based notifications to client-defined webhooks.  
It consumes events from Kafka, persists them in a relational database for auditability and idempotency, and attempts delivery according to the configured subscription rules.

The service is designed as a **background worker**, not a traditional HTTP API.

---

## Responsibilities

- Consume notification events from a Kafka topic
- Ensure idempotent ingestion of incoming events
- Persist notification lifecycle and delivery attempts
- Resolve client subscriptions dynamically
- Dispatch HTTP webhook requests
- Track delivery success and failures
- Support retries through external retry mechanisms

---

## Architecture

The service follows:

- **Hexagonal Architecture (Ports & Adapters)**
- **Clean Architecture**
- **DDD-inspired domain modeling**

### High-level flow

1. Kafka event is consumed
2. Event is ingested and persisted as a `NotificationEvent`
3. Subscription data is resolved via HTTP
4. Webhook delivery is attempted
5. Delivery attempts and outcomes are persisted

### Key layers

- **Domain**: Entities, value objects, business rules
- **Application**: Use cases orchestrating behavior
- **Infrastructure**: Kafka, PostgreSQL, HTTP adapters
- **Interfaces**: Kafka consumer adapter


## Technologies

- **Node.js** + **TypeScript**
- **Kafka** (kafkajs)
- **PostgreSQL**
- **Axios** (HTTP client)
- **Winston** (structured logging)
- **pnpm** (package manager)
- **Docker / Docker Compose** (dependencies)


## Project Structure

```
src/
├── application/
│   ├── dto/
│   ├── ports/
│   └── use-cases/
├── domain/
│   ├── entities/
│   ├── repositories/
│   └── value-objects/
├── infrastructure/
│   ├── db/
│   ├── http/
│   ├── logging/
│   └── messaging/
└── main.ts
```

---

## Prerequisites

- Node.js >= 18
- pnpm
- Docker & Docker Compose
- Kafka broker
- PostgreSQL database

---

## Environment Variables

Create a `.env` file at the project root, copy from `.env.example`



## Running Dependencies (Kafka & Postgres)

Dependencies are expected to be available locally, typically via Docker:
```
docker-compose up -d
```

Ensure Kafka and PostgreSQL are reachable before starting the service.


## Database Initialization

The database schema must be created before running the service.

An init.sql file can be used with Docker Postgres initialization to create:

- notification_events
- notification_attempts
- subscriptions


## Running the Service

Install dependencies:
```
pnpm install
```

Run in development mode (with hot reload):
```
pnpm run dev
```

The service will:
- Connect to Kafka
- Subscribe to the configured topic
- Start consuming events
- Log processing steps and outcomes

## Using the Subscriptions Mock Server (Local Development)

For local development and evaluation, this service is designed to work together with the **Subscriptions Mock Server**.

The mock server replaces:
- The real Subscriptions Service
- External client webhooks
- Manual Kafka producers

This allows running the full notification dispatch flow **locally and deterministically**, without external dependencies.

---

### What the Mock Server Provides

The mock server exposes:

- **`GET /subscriptions/resolve`**  
  Resolves subscriptions by `client_id` and `event_type` (backed by PostgreSQL)

- **`POST /subscriptions/webhook`**  
  Acts as a test webhook endpoint  
  Uses a deterministic query parameter:
  - `?status=200` → successful delivery
  - `?status=500` → failed delivery (retry scenarios)

- **`POST /subscriptions/kafka`**  
  Publishes raw events to Kafka  
  Used to trigger the dispatch workflow end-to-end

---

### Required Configuration

To use the mock server, configure the following environment variables in the **dispatch-service**:

```env
SUBSCRIPTIONS_BASE_URL=http://localhost:3001
WEBHOOK_ALLOW_UNSAFE_TARGETS=true
```

`WEBHOOK_ALLOW_UNSAFE_TARGETS` is only honored outside production and is required for the local HTTP webhook mock. Production webhook delivery requires HTTPS, an exact hostname allowlist through `WEBHOOK_ALLOWED_HOSTS`, and does not follow redirects.

Kafka and PostgreSQL must also be running:
```
KAFKA_BROKERS=localhost:9092
DATABASE_URL=postgresql://notifications_user:notifications_pass@localhost:5432/notifications
```

### Recommended Local Startup Order
1.	Start infrastructure services:
  - PostgreSQL (Docker)
  - Kafka (Docker)
2.	Start the Subscriptions Mock Serve
```
cd notifications-subscription-service
pnpm run dev
```
3.	Start the Notifications Dispatch Service
```
cd notifications-dispatch-service
pnpm run dev
```
4.	Publish a test event:
```
POST http://localhost:3001/subscriptions/kafka
```

### End-to-End Flow (Local)
```
POST /subscriptions/kafka
        ↓
Kafka topic: notifications.dispatch
        ↓
dispatch-service consumes event
        ↓
notification_event persisted
        ↓
subscription resolved via mock server
        ↓
webhook invoked with the configured deterministic status
        ↓
notification_attempt persisted
```

### Notes
- Webhook failures are intentional and used to validate retry and failure handling
- All interactions are logged for observability
- The mock server is not intended for production use

## Integration with Self-Service API

The **Notifications Dispatch Service** is designed to work in conjunction with the **Notifications Self-Service Service**, which provides client-facing capabilities such as event inspection and manual retries.

### How Self-Service Interacts with Dispatch

The Self-Service API allows clients to manually replay failed notification events. When a replay is requested:

1. The Self-Service service validates the notification event
2. The event state is updated to `RETRYING` in PostgreSQL
3. A replay message is published to Kafka
4. The Dispatch Service consumes the message from Kafka
5. The notification delivery flow is executed again as a normal dispatch

This design ensures that:
- Dispatch logic remains centralized
- Retry behavior is consistent across automatic and manual retries
- Client-facing concerns are fully decoupled from delivery mechanisms

---

### Kafka Replay Events

Replay requests generated by the Self-Service API are published to the same Kafka topic consumed by the Dispatch Service.

These events are identical in structure to regular dispatch events, with the only difference being the dispatch source:

- `dispatch_source = SELF_SERVICE`

This allows the Dispatch Service to:
- Track replay attempts accurately
- Differentiate between system retries and manual replays
- Persist all attempts in a unified manner

---

### Benefits of This Integration

- Clear separation of responsibilities
- Full observability of notification lifecycle
- Safe manual intervention without bypassing domain rules
- End-to-end traceability via Kafka and PostgreSQL

---

### Local Development

When running locally, the Dispatch Service can be used together with:
- The **Self-Service API** (port 3002)
- The **Subscriptions Mock Server** (port 3001)

Together, these components allow testing the full notification lifecycle:
event ingestion → dispatch → failure → manual replay → redispatch.

## Logging

Logs are emitted in structured JSON format and include:
- Service lifecycle events
- Kafka consumption events
- Ingestion and dispatch outcomes
- Errors and failures with contextual metadata

This makes the service suitable for aggregation in systems like Datadog, ELK, or CloudWatch.


## Error Handling & Resilience
- Kafka message ingestion is idempotent via `event_id`
- Delivery failures are persisted for retry processing
- Synchronous retries are handled at HTTP level
- Asynchronous retries are expected to be handled by a separate retry service
- `SIGINT` and `SIGTERM` disconnect the Kafka consumer and close PostgreSQL


## Non-goals
- No HTTP API is exposed by this service
- No retry scheduling logic lives here
- No authentication logic (handled upstream)


## Future Improvements
- Add unit testing
- Add dead-letter queue (DLQ) support
- Metrics and tracing (OpenTelemetry)
- Configurable retry policies

## License

This project is provided as part of a technical challenge and is not intended for production use without further hardening.
