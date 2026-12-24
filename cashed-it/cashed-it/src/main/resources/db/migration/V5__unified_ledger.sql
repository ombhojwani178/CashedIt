ALTER TABLE categories ADD kind VARCHAR(10) NOT NULL DEFAULT 'EXPENSE',
    ADD CONSTRAINT ck_category_type CHECK (kind IN ('INCOME','EXPENSE')),
    ADD UNIQUE KEY uq_typed_category(user_id,kind,name), DROP INDEX uq_category_name;

INSERT INTO financial_accounts(user_id,name,kind,opening,colour,icon,preferred)
SELECT DISTINCT user_id,'Legacy expenses','OTHER',0,'#80968a','Wallet',TRUE
FROM expenses WHERE user_id IS NOT NULL;

ALTER TABLE expenses
    MODIFY category_id BIGINT NULL,
    ADD kind VARCHAR(10) NOT NULL DEFAULT 'EXPENSE',
    ADD account_id BIGINT,
    ADD destination_id BIGINT,
    ADD payment_method VARCHAR(20) NOT NULL DEFAULT 'OTHER',
    ADD created_at TIMESTAMP(6) NULL,
    ADD updated_at TIMESTAMP(6) NULL,
    ADD INDEX ix_ledger_type(user_id,kind,expense_date,id),
    ADD INDEX ix_account_date(account_id,user_id,expense_date),
    ADD INDEX ix_destination_date(destination_id,user_id,expense_date),
    ADD FOREIGN KEY(account_id,user_id) REFERENCES financial_accounts(id,user_id),
    ADD FOREIGN KEY(destination_id,user_id) REFERENCES financial_accounts(id,user_id);

UPDATE expenses e JOIN financial_accounts a ON a.user_id=e.user_id
SET e.account_id=a.id WHERE e.account_id IS NULL;

ALTER TABLE expenses
    ADD CONSTRAINT ck_ledger_account CHECK (user_id IS NULL OR account_id IS NOT NULL),
    ADD CONSTRAINT ck_ledger_shape CHECK (
      (kind='TRANSFER' AND destination_id IS NOT NULL AND destination_id<>account_id AND category_id IS NULL)
      OR (kind IN ('INCOME','EXPENSE') AND category_id IS NOT NULL AND destination_id IS NULL)),
    ADD CONSTRAINT ck_ledger_amount CHECK (amount>0);
