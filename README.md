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


## Non-goals
- No HTTP API is exposed by this service
- No retry scheduling logic lives here
- No authentication logic (handled upstream)


## Future Improvements
- Add unit testing
- Add dead-letter queue (DLQ) support
- Metrics and tracing (OpenTelemetry)
- Configurable retry policies
- Graceful shutdown handling for Kafka consumers

## License

This project is provided as part of a technical challenge and is not intended for production use without further hardening.