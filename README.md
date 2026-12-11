[README.md](https://github.com/user-attachments/files/36235805/README.md)
# Smart IT Operations & Asset Lifecycle Platform

A centralized IT operations and asset management platform for tracking IT equipment, employee assignments, support tickets, maintenance activities, warranties, software licenses, and the complete lifecycle of organizational assets.

The project combines a web-based interface with a MySQL relational database and a separate Core Java secure execution layer.

## Features

- **Dashboard:** View an overview of IT assets, tickets, assignments, and operational activity.
- **IT Asset Management:** Register assets, organize them by category, and track their current status.
- **Employee & Department Directory:** Maintain employee and department information.
- **Asset Assignment:** Record which employee is using an asset, including assignment and return dates.
- **Support Ticket Management:** Create and track issues, priorities, technician assignments, and ticket status.
- **Ticket Status History:** Keep a record of ticket status changes.
- **Maintenance Tracking:** Record repair details, technicians, service information, vendors, and maintenance costs.
- **Warranty Management:** Store warranty provider and validity information.
- **Software License Management:** Track software licenses, expiry dates, and assignments.
- **Asset Lifecycle Tracking:** Maintain asset records from purchase and assignment through maintenance, reassignment, and disposal.
- **Reports:** Review operational information through the reporting interface.

## Technology Stack

| Area | Technologies |
|---|---|
| Frontend | React, TypeScript, HTML5, CSS3 |
| Frontend tooling | Vite, Tailwind CSS |
| Web application server | Node.js, Express, TypeScript |
| Database | MySQL 8+ |
| Java execution layer | Core Java (JDK 17+), JDBC |
| Java HTTP server | JDK `HttpServer` |
| Security components | PBKDF2 password hashing, HMAC-SHA256 session tokens, input validation, role-based access control |

## Project Structure

```text
.
├── src/                         # React frontend and UI components
├── server/                      # Web server authentication, database and validation modules
├── server.ts                    # Web application server entry point
├── java-core/
│   ├── sql/
│   │   └── asset_ticket_management.sql
│   ├── src/com/techbridge/itops/
│   │   ├── dao/                  # JDBC data-access classes
│   │   ├── security/             # Database config, validation and security utilities
│   │   ├── server/               # Secure JDK HTTP server
│   │   └── Main.java             # Core Java server entry point
│   └── README.md                 # Java execution-layer instructions
├── public/                       # Static assets
├── package.json
└── README.md
```

## Database Design

The MySQL schema is named `asset_ticket_management`. It contains 13 tables organized into four functional modules, plus a platform-user table for the Java security layer.

| Module | Tables |
|---|---|
| Core master data | `department`, `employee`, `asset_category`, `asset` |
| Support helpdesk | `technician`, `ticket`, `ticket_status_history` |
| Asset lifecycle | `warranty`, `maintenance`, `asset_assignment`, `asset_disposal` |
| Software licensing | `software_license`, `software_assignment` |
| Security | `platform_user` |

Primary keys identify records, while foreign keys connect related records and help maintain referential integrity.

## Getting Started

### Prerequisites

- Node.js and npm
- MySQL 8+
- Java Development Kit (JDK) 17+ for the Core Java execution layer
- MySQL Connector/J for running the Java layer

### 1. Clone the repository

```bash
git clone https://github.com/<your-username>/smart-it-operations-asset-lifecycle-platform.git
cd smart-it-operations-asset-lifecycle-platform
```

### 2. Set up the database

Run the SQL script using the MySQL command line:

```bash
mysql -u root -p < java-core/sql/asset_ticket_management.sql
```

This creates the `asset_ticket_management` database and its tables.

### 3. Configure environment variables

Review `.env.example` and create a local `.env` file for the web application configuration. Set the values required by your environment. Do not commit real API keys, passwords, or signing secrets.

The Java execution layer reads its database settings from environment variables:

```bash
ITOPS_DB_URL=jdbc:mysql://localhost:3306/asset_ticket_management
ITOPS_DB_USER=your_database_user
ITOPS_DB_PASSWORD=your_database_password
```

Set these variables in your operating system or development environment before starting the Java server.

### 4. Install web application dependencies

```bash
npm install
```

### 5. Start the web application

```bash
npm run dev
```

Use the local URL printed in the terminal to open the application.

### 6. Build the frontend

```bash
npm run build
```

## Running the Core Java Execution Layer

The `java-core` directory contains a standalone Core Java backend that uses JDBC and JDK standard libraries without Spring or Hibernate.

1. Make sure MySQL is running and the database schema has been created.
2. Configure `ITOPS_DB_URL`, `ITOPS_DB_USER`, and `ITOPS_DB_PASSWORD`.
3. Make the MySQL Connector/J JAR available on your classpath.
4. Compile and run the Java application.

From the repository root on macOS/Linux:

```bash
mkdir -p java-core/out
javac -d java-core/out $(find java-core/src -name "*.java")
java -cp "java-core/out:lib/mysql-connector-j.jar" com.techbridge.itops.Main
```

On Windows, use the equivalent classpath separator (`;`) and compile the Java source files using your preferred terminal or IDE.

The Java server uses port `8080` by default. You can override it by setting the `PORT` environment variable.

For additional Java-layer details, see [`java-core/README.md`](java-core/README.md).

## Java Security Implementation

The Core Java layer includes:

- Environment-based database configuration.
- JDBC `PreparedStatement` queries for parameterized database operations.
- Explicit transaction handling with rollback for multi-step operations.
- Password hashing using `PBKDF2WithHmacSHA256`.
- HMAC-SHA256 signed session tokens with role information.
- Input validation for identifiers, names, email addresses, dates, costs, and lifecycle states.
- Role-based route enforcement for `ADMIN`, `TECHNICIAN`, and `EMPLOYEE` roles.
- Security response headers and audit logging.

## Testing

The project presentation describes a manual testing approach covering valid and invalid form inputs, database insert/update operations, foreign-key relationships, and end-to-end asset workflows. Test the application in your own environment after configuring the database and services.

## Future Enhancements

Potential extensions include QR/barcode scanning, automatic warranty and license expiry alerts, role-specific login experiences, mobile access, cloud hosting, analytics, and exportable reports.

## Team

**Team TechBridge**

- Gagan Dakholkar


## License

No license file is currently specified. Add a `LICENSE` file if you intend to publish this repository under an open-source license.
