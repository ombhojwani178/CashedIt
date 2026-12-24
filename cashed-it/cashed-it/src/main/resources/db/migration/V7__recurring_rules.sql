CREATE TABLE recurring_rules (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT NOT NULL,
 title VARCHAR(100) NOT NULL,
 amount DECIMAL(12,2) NOT NULL CHECK (amount>0),
 kind VARCHAR(10) NOT NULL CHECK(kind IN ('EXPENSE','INCOME')),
 category_id BIGINT NOT NULL,
 account_id BIGINT NOT NULL,
 payment_method VARCHAR(20) NOT NULL,
 description VARCHAR(500),
 frequency VARCHAR(12) NOT NULL,
 every_days INT NOT NULL CHECK(every_days>0),
 starts DATE NOT NULL,
 ends DATE,
 next_date DATE,
 last_date DATE,
 automatic BOOLEAN NOT NULL,
 paused BOOLEAN NOT NULL,
 cancelled BOOLEAN NOT NULL DEFAULT FALSE,
 UNIQUE(id,user_id),
 FOREIGN KEY (user_id) REFERENCES users(id),
 FOREIGN KEY (category_id,user_id) REFERENCES categories(id,user_id),
 FOREIGN KEY (account_id,user_id) REFERENCES financial_accounts(id,user_id),
 CHECK(ends IS NULL OR ends>=starts)
);
CREATE INDEX ix_rule_due ON recurring_rules(automatic,paused,cancelled,next_date);
CREATE TABLE occurrences (
 rule_id BIGINT NOT NULL,
 user_id BIGINT NOT NULL,
 scheduled_date DATE NOT NULL,
 entry_id BIGINT UNIQUE,
 PRIMARY KEY(rule_id,scheduled_date),
 FOREIGN KEY(rule_id,user_id) REFERENCES recurring_rules(id,user_id),
 FOREIGN KEY(entry_id) REFERENCES expenses(id) ON DELETE SET NULL
);
