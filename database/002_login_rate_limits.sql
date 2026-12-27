CREATE TABLE IF NOT EXISTS login_rate_limits (
  scope VARCHAR(10) NOT NULL
    CHECK (scope IN ('email', 'ip')),

  identifier_hash CHAR(64) NOT NULL,

  failed_attempts INTEGER NOT NULL DEFAULT 0
    CHECK (failed_attempts >= 0),

  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  blocked_until TIMESTAMPTZ,

  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  PRIMARY KEY (scope, identifier_hash)
);

CREATE INDEX IF NOT EXISTS idx_login_rate_limits_updated
  ON login_rate_limits(updated_at);
