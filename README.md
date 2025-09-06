# 👑 BracketBoss - Tournament Bracket Manager

BracketBoss is a full-stack web application designed for creating and managing office and community gaming tournaments. It uses a React frontend, a Node.js/Express backend, a MySQL database, and an Nginx reverse proxy, all containerized with Docker for incredibly easy setup and deployment.

Whether it's for a quick round of Mario Kart during a lunch break or a month-long competitive season of Street Fighter, BracketBoss provides the tools to manage it all.

### ⚠️ Project Status: Beta

BracketBoss is currently in a beta stage. While it is actively being developed and improved, you may encounter bugs or incomplete features. Please feel free to open an issue to report any problems or suggest new features!

## Features

### 👤 User & Session Management
- **Secure, Role-Based Authentication**: A clear distinction between Admin and User roles.
- **Flexible Login Options**: Admins log in with a secure username and password, while regular users can log in by simply selecting their pre-created profile from a department list.
- **Self-Service Password Management**: Users with password-enabled accounts can set or change their own password at any time.
- **Persistent Sessions**: User sessions are securely stored in the database, allowing users to stay logged in.

### 🛠️ Administrative Controls
- **Full User Management Dashboard**: Admins have a dedicated interface to view, bulk-create, rename, archive, and delete users.
- **Department Management**: Create, rename, and delete departments to organize users.
- **Role Management**: Seamlessly promote users to admins (which enables password login) or revoke their admin rights.
- **Global Theme Selector**: Admins can set the UI theme (Default, Dark, Forest) for all users of the application from a central control.

### 🏆 Tournament Management
- **Complete Tournament Lifecycle**: Admins can create, edit, and manage all aspects of a tournament through a dedicated UI.
- **Flexible Enrollment**: Users can self-enroll in open tournaments. Admins also have the power to manually add or remove participants.
- **Balanced Bracket Generation**: Automatically generates a balanced single-elimination bracket with random seeding and correct bye handling for any number of participants.
- **Match Management**: Admins can declare a winner for each match. The system automatically advances the winner to the next round. Individual match results can also be reset if a mistake is made.
- **Automated Scheduling**: Admins can define blackout periods (times when matches should not occur) and automatically generate a complete match schedule based on the tournament's start time and defined match durations.

### ✨ User-Facing Features
- **Central Dashboard**: A clean dashboard to view upcoming, in-progress, and recently finished tournaments.
- **Detailed Tournament View**: Users can view the live bracket, a full list of participants, the match schedule, and a tournament-specific leaderboard.
- **Comprehensive Leaderboards**: A filterable, site-wide leaderboard allows users to see all-time stats, including the most prolific winners and most popular games.

## Tech Stack
- **Frontend**: React, React Router, Axios
- **Backend**: Node.js, Express.js, Passport.js for authentication
- **Database**: MySQL
- **Containerization**: Docker, Docker Compose
- **Reverse Proxy**: Nginx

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
- `DB_DATA_PATH`: (Optional) A local path (e.g., `./mysql-data`) to store database files. If set, data will persist even after running `docker-compose down -v`.

### Application
- `PROXY_PORT`: The port on your host machine that the application will be accessible from (defaults to `80`).
- `CORS_ORIGIN`: The full URL of the frontend application (e.g., `http://localhost:3000`).
- `SESSION_SECRET`: A long, random string used to secure user sessions.
- `ADMIN_USER`: The username for the default administrator account created on first startup.
- `ADMIN_PASSWORD`: The password for the default administrator account.

### LDAP (Optional)
This application supports LDAP for user authentication. Uncomment and fill out the following variables in your `.env` file to enable it.

- `LDAP_URL`: URL of your LDAP server.
- `LDAP_BIND_DN`: The Distinguished Name (DN) for binding to the LDAP server.
- `LDAP_BIND_PASSWORD`: The password for the bind DN.
- `LDAP_SEARCH_BASE`: The base DN to search for users.
- `LDAP_SEARCH_FILTER`: The filter to find a user by their username.

## Future Development
This project was built to fill a gap, and there's always room to grow. Here are some ideas for future development:

- **Bracket Variety**: Support for double-elimination and round-robin tournament formats.
- **Real-time Updates**: Implement WebSockets to provide live updates for brackets and leaderboards as matches are completed.
- **Browser Notifications**: Notify users when their tournament is starting or when a match result has been posted.
- **Enhanced User Profiles**: Allow users to view their own detailed match history and statistics across all tournaments.
- **Team-Based Tournaments**: Introduce the concept of teams to allow for 2v2 or other team-based competitions.

## License
This project is licensed under the Apache License 2.0 with the Commons Clause.

This means you are free to use, modify, and distribute this software. However, under the Commons Clause, you may not sell the software. This is intended to encourage use and contributions while preventing the project from being sold as a commercial product.

Please see the `LICENSE` and `COMMONS_CLAUSE.md` files for more details.