# ShieldAuth - Secure Authentication System

A premium, full-stack User Authentication System featuring secure login/registration, token session cookies, and Role-Based Access Control (RBAC). 

Built with a Node.js/Express backend, SQLite database persistence, and an extremely clean, interactive glassmorphic UI using vanilla HTML, CSS, and JS.

## Features
- **Secure Password Hashing**: Hashed using `bcryptjs` with 12 salt rounds.
- **Session Management**: Handled via signed JSON Web Tokens (JWT) stored in HTTP-Only, SameSite=Strict cookies to protect against XSS and CSRF attacks.
- **Role-Based Access Control (RBAC)**: Supports roles (`user` and `admin`) with distinct dashboard interfaces and API access gates.
- **Form Best Practices**: Accessible inputs, descriptive labels, clear rules checklist, live password strength meter, password reveal toggles, and dynamic styling using modern CSS `:user-invalid` pseudo-classes.
- **Theme Toggle**: Stunning floating toggle between dark and light themes.

---

## Directory Structure
```text
secure-auth/
├── .env                  # Environment configuration
├── package.json          # Dependencies & script configurations
├── server.js             # Express API Server & SQLite DB setup
├── verify.js             # Automated integration test runner
└── public/
    ├── index.html        # Main SPA markup (Auth views, dashboards)
    ├── style.css         # Custom CSS layout & glassmorphic styling
    └── app.js            # Client interactive logic & AJAX endpoints calls
```

---

## Database Schema
The database uses SQLite (`auth.db`). The `users` table schema:
- `id` (INTEGER, Primary Key, Auto-increment)
- `username` (TEXT, Unique, Not Null)
- `email` (TEXT, Unique, Not Null)
- `password_hash` (TEXT, Not Null)
- `role` (TEXT, Not Null, Defaults to `'user'`)
- `created_at` (DATETIME, Defaults to current timestamp)

---

## Seeding & Demo Credentials
On first boot, the server automatically seeds the database with the following demo accounts:
* **Standard User**:
  - Username: `user` (or `user@secureauth.com`)
  - Password: `UserPass123!`
* **System Administrator**:
  - Username: `admin` (or `admin@secureauth.com`)
  - Password: `AdminPass123!`

---

## API Endpoints

### Public / Authentication
- `POST /api/auth/register` - Registers a new user. Performs strength validations, hashes credentials, writes to DB, issues JWT token cookie.
- `POST /api/auth/login` - Authenticates user. Compares hashes, sets cookie session.
- `POST /api/auth/logout` - Clears active token session cookie.
- `GET /api/auth/me` - Verifies current cookie and returns user session profile (username, email, role).

### Administrative (Admin-only)
- `GET /api/admin/users` - Fetches a list of all registered accounts.
- `PUT /api/admin/users/:id/role` - Modifies a user's role (`user` &harr; `admin`). Prevents self-demotions.
- `DELETE /api/admin/users/:id` - Deletes a user account. Prevents self-deletions.

---

## Quick Start Guide

### 1. Installation
Install the project dependencies (Express, better-sqlite3, jsonwebtoken, bcryptjs, cookie-parser, dotenv):
```bash
npm install
```

### 2. Run Integration Tests
Verify all endpoints and security properties pass the automated test suite:
```bash
npm run test
```

### 3. Start the Server
Start the local development server:
```bash
npm start
```
The application will boot up at **[http://localhost:3000](http://localhost:3000)**. Opens your browser to access the auth portal.
