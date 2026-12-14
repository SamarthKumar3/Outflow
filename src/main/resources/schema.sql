CREATE TABLE IF NOT EXISTS accounts (
    username VARCHAR(32) PRIMARY KEY,
    password_hash VARCHAR(100) NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_name VARCHAR(32) NOT NULL REFERENCES accounts(username),
    description VARCHAR(100) NOT NULL,
    category VARCHAR(24) NOT NULL,
    amount DECIMAL(12,2) NOT NULL CHECK (amount > 0),
    spent DATE NOT NULL,
    INDEX by_owner_date (owner_name, spent)
);
CREATE TABLE IF NOT EXISTS budgets (
    owner_name VARCHAR(32) NOT NULL,
    category VARCHAR(24) NOT NULL,
    period_start DATE NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    PRIMARY KEY(owner_name,category,period_start)
);
CREATE TABLE IF NOT EXISTS bills (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    owner_name VARCHAR(32) NOT NULL,
    label VARCHAR(60) NOT NULL,
    category VARCHAR(24) NOT NULL,
    amount DECIMAL(12,2) NOT NULL,
    due_day INT NOT NULL,
    starts DATE NOT NULL,
    ends DATE,
    INDEX bills_owner(owner_name,starts)
);
CREATE TABLE IF NOT EXISTS payments (
    bill_id BIGINT NOT NULL,
    period_start DATE NOT NULL,
    expense_id BIGINT NOT NULL UNIQUE,
    PRIMARY KEY(bill_id,period_start),
    FOREIGN KEY(bill_id) REFERENCES bills(id),
    FOREIGN KEY(expense_id) REFERENCES expenses(id) ON DELETE CASCADE
);
