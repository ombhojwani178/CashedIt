CREATE TABLE users (
    id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(254) COLLATE utf8mb4_0900_as_ci NOT NULL UNIQUE,
    password_hash VARCHAR(60) NOT NULL,
    created_at TIMESTAMP(6) NOT NULL,
    updated_at TIMESTAMP(6) NOT NULL,
    enabled BOOLEAN NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

-- Only pre-existing rows start as legacy. New inserts require an owner.
ALTER TABLE categories
    ADD user_id BIGINT NULL,
    ADD legacy_unassigned BOOLEAN NOT NULL DEFAULT TRUE,
    ADD CONSTRAINT fk_category_user FOREIGN KEY (user_id) REFERENCES users(id),
    ADD UNIQUE KEY uq_category_owner (id, user_id),
    ADD UNIQUE KEY uq_category_name (user_id, name),
    DROP INDEX UKt8o6pivur7nn124jehx7cygw5;

ALTER TABLE categories
    ALTER COLUMN legacy_unassigned SET DEFAULT FALSE,
    ADD CONSTRAINT ck_category_owner CHECK (legacy_unassigned = (user_id IS NULL));

ALTER TABLE expenses
    ADD user_id BIGINT NULL,
    ADD legacy_unassigned BOOLEAN NOT NULL DEFAULT TRUE,
    ADD INDEX ix_expenses_user_date (user_id, expense_date, id),
    ADD CONSTRAINT fk_expense_user FOREIGN KEY (user_id) REFERENCES users(id),
    ADD CONSTRAINT fk_expense_owned_category FOREIGN KEY (category_id, user_id)
        REFERENCES categories(id, user_id);

ALTER TABLE expenses
    ALTER COLUMN legacy_unassigned SET DEFAULT FALSE,
    ADD CONSTRAINT ck_expense_owner CHECK (legacy_unassigned = (user_id IS NULL));
