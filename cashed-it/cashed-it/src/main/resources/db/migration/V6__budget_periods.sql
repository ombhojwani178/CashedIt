CREATE TABLE budgets (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT NOT NULL,
 name VARCHAR(80) NOT NULL,
 amount DECIMAL(16,2) NOT NULL CHECK(amount>0),
 category_id BIGINT,
 starts DATE NOT NULL,
 ends DATE,
 kind VARCHAR(12) NOT NULL CHECK(kind IN ('MONTHLY','ONCE')),
 description VARCHAR(300),
 active BOOLEAN NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id),
 FOREIGN KEY(category_id,user_id) REFERENCES categories(id,user_id),
 CHECK (ends IS NULL OR ends>=starts)
);
CREATE INDEX ix_budget_period ON budgets(user_id,active,starts,ends);
