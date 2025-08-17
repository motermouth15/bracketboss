# BracketBoss - Tournament Bracket Manager

This is a full-stack web application for creating and managing office gaming tournaments. It uses a React frontend, a Node.js/Express backend, a MySQL database, and an Nginx reverse proxy, all containerized with Docker for easy setup and deployment.

## Features
- **User & Session Management**:
  - Secure, role-based authentication (Admin vs. User).
  - Admins log in with a username and password.
  - Regular users select their department and name to log in.
  - Users can set or change their own password via a user menu.
  - Persistent sessions are stored in the database.
- **Admin Controls**:
  - **User Management**: A dedicated dashboard to view, bulk-create, rename, archive, and delete users.
  - **Role Management**: Promote users to admin (setting a password) or revoke admin rights.
  - **Theme Selector**: Admins can switch between multiple UI themes (Default, Dark, Forest).
- **Tournament Management**:
- **Lifecycle**: Admins can create, edit, and manage tournaments through a dedicated UI.
  - **Enrollment**: Users can self-enroll in open tournaments. Admins can also manually add/remove participants.
  - **Bracket Generation**: Automatically generates a single-elimination bracket with random seeding and bye handling.
  - **Match Management**: Admins can declare winners for each match, which automatically advances the winner to the next round. They can also reset individual match results.
  - **Scheduling**: Admins can define blackout periods and automatically generate a match schedule based on the tournament's start time and match durations.
- **User-Facing Features**:
  - **Dashboard**: View upcoming, in-progress, and recently finished tournaments.
  - **Tournament Details**: View the live bracket, participant list, schedule, and tournament-specific leaderboard.
  - **Leaderboards**: View an overall, filterable leaderboard to see all-time stats.

## Project Structure
```
.
├── backend/
│   ├── config/
│   │   ├── db.js
│   │   └── passport.js
│   ├── middleware/
│   │   └── auth.js
│   ├── routes/
│   │   ├── auth.js
│   │   ├── leaderboard.js
│   │   ├── tournaments.js
│   │   ├── departments.js
│   │   └── users.js
│   ├── Dockerfile
│   ├── package.json
│   └── server.js
├── db/
│   └── init/
│       └── init.sh
├── frontend/
│   ├── public/
│   └── src/
├── proxy/
│   └── nginx.conf
├── .env
├── .env.example
├── docker-compose.yml
└── README.md
```

## Getting Started

1.  **Clone the repository.**
2.  **Create an environment file:**
    - Copy the example environment file: `cp .env.example .env`
    - Edit the `.env` file and fill in your desired credentials and settings. **Do not commit the `.env` file to version control.**
3.  **Run the application:**
    - From the root of the project, run the following command. This will build the Docker images and start all the services.
    ```bash
    docker-compose up --build
    ```
4.  **Access the application:**
    - Open your web browser and navigate to `http://localhost`. The default port is `80`, but you can change this by setting `PROXY_PORT` in your `.env` file.

## Environment Variables
The following variables need to be set in your `.env` file:

### Database
- `DB_NAME`: The name of the database (e.g., `tournament_db`).
- `DB_USER`: The username for the backend service to connect to the database.
- `DB_PASSWORD`: The password for the `DB_USER`.
- `DB_ROOT_PASSWORD`: The root password for the MySQL database instance.
- `DB_DATA_PATH`: (Optional) A local path (e.g., `./mysql-data`) to store database files. If set, data will persist even after running `docker-compose down -v`. If unset, a Docker-managed volume is used.

### Application
- `PROXY_PORT`: The port on your host machine that the application will be accessible from (defaults to `80`).
- `CORS_ORIGIN`: The full URL of the frontend application (e.g., `http://localhost:3000` for development, `https://bracketboss.com` for production).
- `SESSION_SECRET`: A long, random string used to secure user sessions.
- `ADMIN_USER`: The username for the default administrator account created on first startup.
- `ADMIN_PASSWORD`: The password for the default administrator account.

### LDAP (Optional)
- `LDAP_URL`: URL of your LDAP server (e.g., `ldap://your.ldap.server`).
- `LDAP_BIND_DN`: The Distinguished Name (DN) for binding to the LDAP server.
- `LDAP_BIND_PASSWORD`: The password for the bind DN.
- `LDAP_SEARCH_BASE`: The base DN to search for users.
- `LDAP_SEARCH_FILTER`: The filter to find a user by their username.

## Possible Future Improvements
- **Global User Sign-up Toggle**: An admin setting to enable or disable the non-admin user selection login flow, effectively making the system admin-only if desired.
- **Bracket Variety**: Support for double-elimination and round-robin tournament formats.
- **Real-time Updates**: Implement WebSockets to provide live updates for brackets and leaderboards as matches are completed.
- **User Profiles**: Allow users to view their own match history and statistics across all tournaments.