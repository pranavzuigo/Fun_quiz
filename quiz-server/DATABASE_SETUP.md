# MySQL database setup

## Requirements

- MySQL Server
- Node.js
- The existing `friend_quiz` database
- A dedicated application MySQL account

Do not use the MySQL root account for the application.

## Local configuration

Add the following keys to `quiz-server/.env`:

```dotenv
MYSQL_HOST=localhost
MYSQL_PORT=3306
MYSQL_DATABASE=friend_quiz
MYSQL_USER=friend_quiz_app
MYSQL_PASSWORD=your-local-password
```

The password is local and must not be committed. `.env` is excluded by `.gitignore`.

## Create the application account

Execute this in MySQL Workbench while connected as an administrative account, replacing the
password once. Do not place the real password in documentation or source files.

```sql
CREATE USER IF NOT EXISTS 'friend_quiz_app'@'localhost'
  IDENTIFIED BY 'replace-with-local-password';

GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, REFERENCES
  ON friend_quiz.* TO 'friend_quiz_app'@'localhost';

FLUSH PRIVILEGES;
```

## Test the connection

```powershell
npm run db:test
```

## Preflight and migrate

The preflight never connects or writes to MySQL:

```powershell
npm run db:preflight
```

After the preflight passes, import the existing JSON data:

```powershell
npm run db:migrate
```

The migration is transactional for data writes and safe to rerun. It uses `CREATE TABLE IF NOT
EXISTS` and never drops or truncates database objects.

## Start the application

```powershell
npm start
```

Startup fails explicitly if MySQL configuration or migrated application data is missing.

## Runtime deployment constraint

MySQL saves are serialized within one Node.js process. The application has no cross-process
lock or optimistic version check, and each save reconciles the complete in-memory collection
snapshot. Run exactly one application instance while using MySQL. Multiple instances are not
safe because an instance with stale cached data could overwrite or remove changes made by
another instance.
