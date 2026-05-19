CREATE TABLE push_subscriptions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  endpoint   TEXT NOT NULL UNIQUE,
  p256dh     TEXT NOT NULL,
  auth       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_push_subscriptions_user ON push_subscriptions(user_id);

ALTER TABLE push_subscriptions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own push subscriptions" ON push_subscriptions
  FOR ALL USING (auth.uid() = user_id);

-- One row per user. ON CONFLICT (user_id) DO UPDATE replaces stale schedules atomically.
-- Old QStash jobs become no-ops because their notification_id no longer matches.
CREATE TABLE push_notification_schedule (
  user_id         UUID PRIMARY KEY REFERENCES profiles(id) ON DELETE CASCADE,
  notification_id UUID NOT NULL DEFAULT gen_random_uuid(),
  ends_at         TIMESTAMPTZ NOT NULL,
  cancelled       BOOLEAN NOT NULL DEFAULT false,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE push_notification_schedule ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own push schedule" ON push_notification_schedule
  FOR ALL USING (auth.uid() = user_id);
