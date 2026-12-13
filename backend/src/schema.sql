CREATE TABLE IF NOT EXISTS results (
    draw_date TEXT,
    prize_15_cents INTEGER,
    prize_14_cents INTEGER,
    prize_tiers_json TEXT,
    contest INTEGER PRIMARY KEY CHECK(contest BETWEEN 1 AND 1000000),
    n01 INTEGER NOT NULL, n02 INTEGER NOT NULL, n03 INTEGER NOT NULL,
    n04 INTEGER NOT NULL, n05 INTEGER NOT NULL, n06 INTEGER NOT NULL,
    n07 INTEGER NOT NULL, n08 INTEGER NOT NULL, n09 INTEGER NOT NULL,
    n10 INTEGER NOT NULL, n11 INTEGER NOT NULL, n12 INTEGER NOT NULL,
    n13 INTEGER NOT NULL, n14 INTEGER NOT NULL, n15 INTEGER NOT NULL,
    CHECK(n01 >= 1 AND n15 <= 25 AND n01 < n02 AND n02 < n03 AND n03 < n04
      AND n04 < n05 AND n05 < n06 AND n06 < n07 AND n07 < n08 AND n08 < n09
      AND n09 < n10 AND n10 < n11 AND n11 < n12 AND n12 < n13 AND n13 < n14 AND n14 < n15)
);
CREATE TABLE IF NOT EXISTS metadata (id INTEGER PRIMARY KEY CHECK(id = 1), revision INTEGER NOT NULL DEFAULT 0);
INSERT OR IGNORE INTO metadata(id, revision) VALUES(1, 0);
CREATE TABLE IF NOT EXISTS imports (
    id TEXT PRIMARY KEY,
    source TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    report TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bets (
    id TEXT PRIMARY KEY,
    contest INTEGER NOT NULL CHECK(contest BETWEEN 1 AND 1000000),
    draw_date TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    numbers TEXT NOT NULL,
    mask INTEGER NOT NULL CHECK(mask > 0 AND mask < 33554432),
    source TEXT NOT NULL,
    price_cents INTEGER,
    prize_cents INTEGER,
    hits INTEGER CHECK(hits BETWEEN 0 AND 15),
    checked_at TEXT,
    origin_type TEXT,
    strategy_name TEXT,
    rules_summary TEXT,
    UNIQUE(contest, mask)
);
CREATE INDEX IF NOT EXISTS bets_contest ON bets(contest);

CREATE TABLE IF NOT EXISTS saved_strategies (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    text TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now'))
);

CREATE TABLE IF NOT EXISTS saved_simulations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ','now')),
    mode TEXT NOT NULL,
    from_contest INTEGER NOT NULL,
    to_contest INTEGER NOT NULL,
    revision INTEGER NOT NULL,
    text TEXT NOT NULL,
    total_games INTEGER NOT NULL,
    compared INTEGER NOT NULL,
    strategy_json TEXT NOT NULL,
    baseline_json TEXT NOT NULL,
    expected_json TEXT NOT NULL,
    paid_cents INTEGER NOT NULL,
    strategy_gain_cents INTEGER NOT NULL,
    baseline_gain_cents INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS bet_prices (
    effective_from TEXT NOT NULL,
    numbers_count INTEGER NOT NULL CHECK(numbers_count BETWEEN 15 AND 20),
    price_cents INTEGER NOT NULL CHECK(price_cents > 0),
    PRIMARY KEY (effective_from, numbers_count)
);

INSERT OR IGNORE INTO bet_prices(effective_from, numbers_count, price_cents) VALUES
    ('2020-01-01', 15, 350),
    ('2020-01-01', 16, 5600),
    ('2020-01-01', 17, 47600),
    ('2020-01-01', 18, 285600),
    ('2020-01-01', 19, 1356600),
    ('2020-01-01', 20, 5426400);
