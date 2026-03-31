export type SampleDataset = {
  id: string;
  label: string;
  icon: string;
  description: string;
  sql: string;
};

export const SAMPLE_DATASETS: SampleDataset[] = [
  {
    id: 'employees',
    label: 'HR / Employees',
    icon: '👔',
    description: 'Departments, employees, salaries, projects',
    sql: `
-- HR Database
CREATE TABLE departments (
  id        INTEGER PRIMARY KEY,
  name      TEXT NOT NULL,
  location  TEXT,
  budget    REAL
);

CREATE TABLE employees (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  email       TEXT UNIQUE,
  dept_id     INTEGER REFERENCES departments(id),
  title       TEXT,
  salary      REAL,
  hired_on    TEXT,
  is_active   INTEGER DEFAULT 1
);

CREATE TABLE projects (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  dept_id     INTEGER REFERENCES departments(id),
  status      TEXT DEFAULT 'active',
  started_on  TEXT,
  budget      REAL
);

CREATE TABLE project_members (
  project_id  INTEGER REFERENCES projects(id),
  employee_id INTEGER REFERENCES employees(id),
  role        TEXT,
  PRIMARY KEY (project_id, employee_id)
);

INSERT INTO departments VALUES
  (1, 'Engineering',   'San Francisco', 1200000),
  (2, 'Product',       'New York',       800000),
  (3, 'Sales',         'Austin',         600000),
  (4, 'Data Science',  'Remote',         900000),
  (5, 'Design',        'New York',       400000);

INSERT INTO employees VALUES
  (1,  'Alice Chen',     'alice@corp.io',   1, 'Staff Engineer',       145000, '2019-03-15', 1),
  (2,  'Bob Martinez',   'bob@corp.io',     1, 'Senior Engineer',      128000, '2020-07-01', 1),
  (3,  'Carol Park',     'carol@corp.io',   2, 'Product Manager',      132000, '2018-11-20', 1),
  (4,  'David Kim',      'david@corp.io',   4, 'ML Engineer',          138000, '2021-01-10', 1),
  (5,  'Eve Johnson',    'eve@corp.io',     3, 'Account Executive',     92000, '2020-04-22', 1),
  (6,  'Frank Lee',      'frank@corp.io',   1, 'Engineer II',          108000, '2022-02-28', 1),
  (7,  'Grace Liu',      'grace@corp.io',   5, 'Senior Designer',      115000, '2019-09-14', 1),
  (8,  'Hank Torres',    'hank@corp.io',    3, 'Sales Manager',        110000, '2017-06-05', 1),
  (9,  'Iris Wong',      'iris@corp.io',    4, 'Data Analyst',          98000, '2023-01-03', 1),
  (10, 'Jake Smith',     'jake@corp.io',    2, 'Product Analyst',       95000, '2021-08-17', 0);

INSERT INTO projects VALUES
  (1, 'Platform Rewrite',  1, 'active',    '2023-01-01', 500000),
  (2, 'Mobile App v3',     2, 'active',    '2023-06-01', 300000),
  (3, 'Sales CRM',         3, 'completed', '2022-01-01', 150000),
  (4, 'ML Recommender',    4, 'active',    '2023-03-15', 400000),
  (5, 'Design System',     5, 'active',    '2023-09-01', 180000);

INSERT INTO project_members VALUES
  (1, 1, 'Tech Lead'), (1, 2, 'Engineer'), (1, 6, 'Engineer'),
  (2, 3, 'PM'),        (2, 7, 'Designer'),
  (3, 8, 'Owner'),     (3, 5, 'Contributor'),
  (4, 4, 'Lead'),      (4, 9, 'Analyst'),
  (5, 7, 'Lead');
    `.trim(),
  },

  {
    id: 'ecommerce',
    label: 'E-Commerce',
    icon: '🛒',
    description: 'Products, customers, orders, order items',
    sql: `
-- E-Commerce Database
CREATE TABLE categories (
  id    INTEGER PRIMARY KEY,
  name  TEXT NOT NULL,
  slug  TEXT UNIQUE
);

CREATE TABLE products (
  id          INTEGER PRIMARY KEY,
  name        TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id),
  price       REAL NOT NULL,
  stock       INTEGER DEFAULT 0,
  sku         TEXT UNIQUE,
  active      INTEGER DEFAULT 1
);

CREATE TABLE customers (
  id          INTEGER PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  name        TEXT,
  country     TEXT,
  joined_on   TEXT
);

CREATE TABLE orders (
  id           INTEGER PRIMARY KEY,
  customer_id  INTEGER REFERENCES customers(id),
  status       TEXT DEFAULT 'pending',
  total        REAL,
  created_at   TEXT,
  shipped_at   TEXT
);

CREATE TABLE order_items (
  id          INTEGER PRIMARY KEY,
  order_id    INTEGER REFERENCES orders(id),
  product_id  INTEGER REFERENCES products(id),
  qty         INTEGER,
  unit_price  REAL
);

INSERT INTO categories VALUES
  (1,'Electronics','electronics'),(2,'Books','books'),
  (3,'Clothing','clothing'),(4,'Home & Garden','home-garden'),(5,'Sports','sports');

INSERT INTO products VALUES
  (1, 'Wireless Headphones',  1, 89.99,  142, 'WH-001', 1),
  (2, 'USB-C Hub 7-port',     1, 49.99,   88, 'HB-002', 1),
  (3, 'Clean Code (book)',    2, 35.00,  320, 'BK-003', 1),
  (4, 'Mechanical Keyboard',  1,129.00,   54, 'KB-004', 1),
  (5, 'Running Shoes',        5,110.00,   77, 'SH-005', 1),
  (6, 'Yoga Mat',             5, 29.99,  200, 'YM-006', 1),
  (7, 'Desk Lamp LED',        4, 44.99,  115, 'DL-007', 1),
  (8, 'Python Cookbook',      2, 42.00,  160, 'BK-008', 1),
  (9, 'Cotton T-Shirt',       3, 19.99,  500, 'TS-009', 1),
  (10,'Standing Desk Mat',    4, 69.99,   60, 'DM-010', 1);

INSERT INTO customers VALUES
  (1,'alice@example.com','Alice Chen','US','2022-01-15'),
  (2,'bob@example.com','Bob Martinez','CA','2022-03-10'),
  (3,'carol@example.com','Carol Park','UK','2022-07-22'),
  (4,'david@example.com','David Kim','DE','2023-01-05'),
  (5,'eve@example.com','Eve Johnson','US','2023-04-18');

INSERT INTO orders VALUES
  (1,1,'shipped', 179.97,'2024-01-10','2024-01-12'),
  (2,2,'delivered',164.99,'2024-01-14','2024-01-17'),
  (3,3,'pending',  77.00,'2024-02-01', NULL),
  (4,1,'shipped',  69.99,'2024-02-05','2024-02-07'),
  (5,4,'delivered',219.98,'2024-02-10','2024-02-13'),
  (6,5,'cancelled', 35.00,'2024-02-15', NULL);

INSERT INTO order_items VALUES
  (1,1,1,1,89.99),(2,1,2,1,49.99),(3,1,9,2,19.99),
  (4,2,4,1,129.00),(5,2,7,1,44.99),
  (6,3,3,1,35.00),(7,3,8,1,42.00),
  (8,4,10,1,69.99),
  (9,5,1,1,89.99),(10,5,4,1,129.00),
  (11,6,3,1,35.00);
    `.trim(),
  },

  {
    id: 'library',
    label: 'Library',
    icon: '📚',
    description: 'Books, authors, members, loans',
    sql: `
-- Library Database
CREATE TABLE authors (
  id      INTEGER PRIMARY KEY,
  name    TEXT NOT NULL,
  country TEXT,
  born    INTEGER
);

CREATE TABLE books (
  id         INTEGER PRIMARY KEY,
  title      TEXT NOT NULL,
  author_id  INTEGER REFERENCES authors(id),
  isbn       TEXT UNIQUE,
  genre      TEXT,
  year       INTEGER,
  pages      INTEGER,
  copies     INTEGER DEFAULT 1
);

CREATE TABLE members (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL,
  email      TEXT UNIQUE,
  joined_on  TEXT,
  plan       TEXT DEFAULT 'basic'
);

CREATE TABLE loans (
  id          INTEGER PRIMARY KEY,
  book_id     INTEGER REFERENCES books(id),
  member_id   INTEGER REFERENCES members(id),
  loaned_on   TEXT NOT NULL,
  due_on      TEXT NOT NULL,
  returned_on TEXT
);

INSERT INTO authors VALUES
  (1,'Robert C. Martin','US',1952),
  (2,'Martin Fowler','UK',1963),
  (3,'Andrew Hunt','US',1964),
  (4,'Donald Knuth','US',1938),
  (5,'Sandi Metz','US',NULL);

INSERT INTO books VALUES
  (1,'Clean Code',             1,'978-0-13-235088-4','Programming',2008,431,3),
  (2,'Refactoring',            2,'978-0-13-468599-1','Programming',2018,448,2),
  (3,'The Pragmatic Programmer',3,'978-0-13-595705-9','Programming',2019,352,4),
  (4,'The Art of Computer Programming',4,'978-0-20-148517-0','CS',1968,672,1),
  (5,'Practical Object-Oriented Design',5,'978-0-13-445647-9','OOP',2018,240,2);

INSERT INTO members VALUES
  (1,'Alice Chen','alice@lib.io','2021-01-15','premium'),
  (2,'Bob Lee','bob@lib.io','2021-06-30','basic'),
  (3,'Carol Wu','carol@lib.io','2022-03-12','premium'),
  (4,'Dan Fox','dan@lib.io','2023-01-05','basic'),
  (5,'Eva Reyes','eva@lib.io','2023-09-20','premium');

INSERT INTO loans VALUES
  (1,1,1,'2024-01-10','2024-01-24','2024-01-22'),
  (2,2,2,'2024-01-15','2024-01-29', NULL),
  (3,3,3,'2024-01-20','2024-02-03','2024-02-01'),
  (4,1,4,'2024-02-01','2024-02-15', NULL),
  (5,5,1,'2024-02-10','2024-02-24', NULL),
  (6,4,3,'2024-02-12','2024-02-26','2024-02-25');
    `.trim(),
  },
];

// Starter SQL shown in the editor when playground loads
export const PLAYGROUND_STARTER = `-- SQL Playground — SQLite in your browser
-- Ctrl/Cmd + Enter to run  |  Click any table name in the schema panel to query it

-- Try a sample dataset from the toolbar (👔 HR, 🛒 E-Commerce, 📚 Library)
-- or create your own tables right here:

CREATE TABLE IF NOT EXISTS notes (
  id        INTEGER PRIMARY KEY AUTOINCREMENT,
  title     TEXT    NOT NULL,
  body      TEXT,
  created   TEXT    DEFAULT (date('now'))
);

INSERT INTO notes (title, body) VALUES
  ('Hello World', 'My first row in the SQL Playground!'),
  ('Quick tip',   'Use Ctrl/Cmd+Enter to run queries instantly.');

SELECT * FROM notes;
`;
