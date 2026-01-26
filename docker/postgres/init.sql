CREATE TABLE subscriptions (
    id                UUID PRIMARY KEY,
    client_id         UUID NOT NULL,
    webhook_url       TEXT NOT NULL,
    http_method       VARCHAR(10) NOT NULL,
    expected_status   INTEGER NOT NULL,
    event_type        VARCHAR(100) NOT NULL,
    status            VARCHAR(20) NOT NULL DEFAULT 'active',
    created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_subscriptions_client_event
        UNIQUE (client_id, event_type)
);

-- Add indixes

CREATE INDEX idx_subscriptions_client_id
    ON subscriptions (client_id);

CREATE INDEX idx_subscriptions_event_type
    ON subscriptions (event_type);

CREATE INDEX idx_subscriptions_status
    ON subscriptions (status);


CREATE TABLE notification_events (
    id            UUID PRIMARY KEY,          -- notification_event_id
    event_id      UUID NOT NULL UNIQUE,       -- idempotency key (Kafka/Core)
    client_id     UUID NOT NULL,
    event_type    VARCHAR(100) NOT NULL,
    event_payload JSONB NOT NULL,
    state         VARCHAR(20) NOT NULL,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT uq_notification_events_event_id
        UNIQUE (event_id),

    CONSTRAINT chk_notification_event_state
        CHECK (state IN (
            'PENDING',
            'DELIVERING',
            'RETRYING',
            'DELIVERED',
            'FAILED'
        ))
);

-- Add indixes

CREATE INDEX idx_notification_events_client_id
    ON notification_events (client_id);

CREATE INDEX idx_notification_events_state
    ON notification_events (state);

CREATE INDEX idx_notification_events_created_at
    ON notification_events (created_at);

CREATE INDEX idx_notification_events_event_type
    ON notification_events (event_type);


CREATE TABLE notification_attempts (
    id                    UUID PRIMARY KEY,
    notification_event_id UUID NOT NULL,
    attempt_number        INTEGER NOT NULL,
    dispatch_source       VARCHAR(20) NOT NULL,
    status                VARCHAR(10) NOT NULL,
    webhook_url           TEXT NOT NULL,
    request_method        VARCHAR(10) NOT NULL,
    request_payload       JSONB NOT NULL,
    response_status       INTEGER,
    response_body         JSONB,
    error_message         TEXT,
    attempted_at          TIMESTAMPTZ NOT NULL DEFAULT now(),

    CONSTRAINT fk_notification_event
        FOREIGN KEY (notification_event_id)
        REFERENCES notification_events (id)
        ON DELETE CASCADE,

    CONSTRAINT chk_notification_attempt_status
        CHECK (status IN ('SUCCESS', 'FAILED')),

    CONSTRAINT chk_notification_attempt_dispatch_source
        CHECK (dispatch_source IN (
            'SYSTEM',
            'RETRY_SERVICE',
            'SELF_SERVICE'
        ))
);

CREATE INDEX idx_attempts_notification_event_id
    ON notification_attempts (notification_event_id);

CREATE INDEX idx_attempts_attempted_at
    ON notification_attempts (attempted_at);

CREATE UNIQUE INDEX uq_attempt_number_per_event
    ON notification_attempts (notification_event_id, attempt_number);
