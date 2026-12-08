# Queueless – Queue Management System

## 1. Project Title

**Queueless – Queue Management System**

## 2. Project Overview

Queueless is a web-based queue management system designed to make service queues easier to use and manage. Visitors can register for a service and receive a digital queue token. Backend API endpoints support administrator authentication and queue management. The frontend currently uses sample browser data and has not yet been connected to those APIs.

## 3. Project Objectives

- Reduce the need for visitors to wait in physical lines.
- Provide visitors with a clear digital token and queue information.
- Help administrators organize and monitor service queues.
- Build the project in phases, beginning with the frontend.

## 4. Key Features

- Visitor Registration
- Digital Token Generation
- Token Confirmation
- Public Queue Display
- Admin Login
- Admin Dashboard
- Token Management
- Queue Control
- Closed Token Editing

The project contains frontend screens and backend endpoints for these features. The frontend screens are not yet connected to the backend APIs.

## 5. Project Modules

- **Visitor Registration:** Collects a visitor's details and selected service.
- **Digital Token Generation:** Assigns a queue token to a registered visitor.
- **Token Confirmation:** Presents the visitor's token and related queue information.
- **Public Queue Display:** Shows queue progress for visitors.
- **Admin Login:** Provides an entry point for administrators.
- **Admin Dashboard:** Summarizes queue activity for administrators.
- **Token Management:** Supports reviewing and finding queue tokens.
- **Queue Control:** Supports managing the order and progress of the queue.
- **Closed Token Editing:** Provides a screen for updating details associated with a closed token.

## 6. Technology Stack

- **Frontend:** HTML5, CSS, and JavaScript
- **Backend:** PHP with PDO
- **Database:** MySQL (local development with XAMPP)
- **API style:** PHP endpoints returning JSON
- **Project type:** Web-based Queue Management System

## 7. Project Folder Structure

The project uses the following existing folders and files:

```text
Queueless/
├── backend/
│   ├── api/
│   │   ├── admin_auth.php
│   │   ├── dashboard_stats.php
│   │   ├── edit_closed_token.php
│   │   ├── generate_token.php
│   │   ├── get_token_status.php
│   │   ├── manage_tokens.php
│   │   ├── public_display.php
│   │   ├── queue_control.php
│   │   └── register_visitor.php
│   └── config/
│       ├── config.php
│       └── db.php
├── database/
│   └── schema.sql
├── frontend/
│   ├── index.html
│   ├── register.html
│   ├── token-confirmation.html
│   ├── public-display.html
│   ├── public-queue-display.html
│   ├── admin-login.html
│   ├── admin-dashboard.html
│   ├── token-management.html
│   ├── queue-control.html
│   ├── closed-token-edit.html
│   └── assets/
│       ├── css/
│       │   └── style.css
│       └── js/
│           ├── main.js
│           ├── registration.js
│           ├── token.js
│           ├── admin.js
│           └── queue.js
├── documentation/
│   └── README.md
└── README.md
```

## 8. How to Run the Frontend and Backend

### A. Prepare the database with XAMPP

1. Open the **XAMPP Control Panel** and start **MySQL**. Start **Apache** as well if you plan to use phpMyAdmin through XAMPP.
2. Open `http://localhost/phpmyadmin` in a browser and sign in to your local MySQL server.
3. Select **Import**, choose `database/schema.sql`, then click **Import** or **Go**.
4. Confirm that the `queueless_db` database and its tables were created. The schema inserts the demo admin account and the sample services.

### B. Configure and run the PHP backend

1. In VS Code, open **Terminal** → **New Terminal**. Make sure the terminal is at the project root (`C:\Projects\queueless`).
2. If your MySQL `root` account has a password, set it for this terminal before starting PHP:
   ```powershell
   $env:QUEUELESS_DB_PASS = "your-local-MySQL-root-password"
   ```
   Leave this variable unset if the account has an empty password. Do not put your real password in a public repository.
3. Start PHP's local development server:
   ```powershell
   C:\xampp\php\php.exe -S 127.0.0.1:8000 -t C:\Projects\queueless
   ```
   If `php` is already on your PATH, you can use `php -S 127.0.0.1:8000 -t C:\Projects\queueless` instead. Keep this terminal open while testing.
4. The backend API base URL is `http://127.0.0.1:8000/backend/api/`. For example, the visitor-registration endpoint is `http://127.0.0.1:8000/backend/api/register_visitor.php`.

### C. Run the frontend

1. In VS Code Explorer, open the `frontend` folder.
2. Right-click `frontend/index.html` and select **Open with Live Server**. If Live Server is not installed, install it from the VS Code Extensions view first.
3. The home page should open in your browser, usually at `http://127.0.0.1:5500/frontend/index.html`.

**Current integration note:** The frontend JavaScript still uses sample data in the browser; it does not yet call the PHP APIs. Test backend endpoints separately with a REST client, such as the Thunder Client VS Code extension. The backend admin login endpoint verifies the demo credentials, but the current frontend login page is still a local demo and does not use that endpoint.

## 9. Current Development Status

The project is in **Phase 2 – Core Development**. The PHP API files and MySQL schema are in place. Configure the local database connection and import the schema before testing the APIs. Frontend-to-API integration remains to be completed, so the browser pages currently demonstrate sample data rather than database-backed queue data.

## 10. Future Enhancements

- Connect the frontend pages to the PHP endpoints using `fetch()`.
- Add end-to-end testing for frontend and API workflows.
- Add real-time queue updates.
- Prepare deployment configuration and production security settings.

## 11. Project Team

- **Project name:** Queueless – Queue Management System
- **Project ID:** PRJ-02
- **Team:** Queueless project team

## Project Schedule

- **Project phase:** Phase 2 – Core Development
- **Start date:** 07 December 2026
- **End date:** 31 December 2026