DO $$
BEGIN
  IF EXISTS (
    SELECT 1
      FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'users'
       AND column_name = 'status'
       AND data_type <> 'USER-DEFINED'
  ) THEN
    IF EXISTS (
      SELECT 1
        FROM users
       WHERE status IS NULL
          OR status NOT IN ('active', 'suspended', 'deleted')
    ) THEN
      RAISE EXCEPTION 'Cannot convert users.status to UserStatus: invalid status values exist';
    END IF;

    ALTER TABLE users
      DROP CONSTRAINT IF EXISTS users_status_check;

    ALTER TABLE users
      ALTER COLUMN status DROP DEFAULT,
      ALTER COLUMN status TYPE "UserStatus" USING status::text::"UserStatus",
      ALTER COLUMN status SET DEFAULT 'active'::"UserStatus";
  END IF;
END
$$;

ALTER TABLE user_roles
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;
