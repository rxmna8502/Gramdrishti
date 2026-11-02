-- Pending email verification is separate from active accounts and never stores plaintext secrets.
CREATE TABLE identity.email_challenges (
    id UUID PRIMARY KEY,
    email VARCHAR(254) NOT NULL,
    purpose VARCHAR(20) NOT NULL CHECK (purpose IN ('LOGIN', 'REGISTER')),
    code_hash VARCHAR(100) NOT NULL,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
    sent_at TIMESTAMP WITH TIME ZONE NOT NULL,
    window_start TIMESTAMP WITH TIME ZONE NOT NULL,
    sends INTEGER NOT NULL CHECK (sends >= 0),
    attempts INTEGER NOT NULL CHECK (attempts >= 0),
    consumed BOOLEAN NOT NULL,
    username VARCHAR(80),
    full_name VARCHAR(180),
    password_hash VARCHAR(100),
    organization_code VARCHAR(120),
    CONSTRAINT uq_email_challenge UNIQUE (email, purpose)
);
CREATE INDEX idx_email_challenge_expiry ON identity.email_challenges(expires_at);
