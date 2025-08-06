# BracketBoss - Tournament Bracket Manager

This is a web-based application for managing office gaming tournaments. It uses a React frontend, a Node.js backend with Express, a MySQL database for persistent storage, and an Nginx reverse proxy. The entire application is containerized with Docker Compose for easy setup and deployment.

## Features
- **User Authentication**: Secure login system for both regular users and administrators. Supports local password-based auth for admins and a department/user selection for non-admins.
- **Persistent Sessions**: User sessions are stored in the MySQL database, ensuring users remain logged in across server restarts.
- **Admin Dashboard**: A dedicated User Management page for admins to:
  - View all registered users.
  - Bulk-create new users.
  - Promote/demote admin status.
  - Archive and delete users.
- **Tournament Management**:
  - Admins can create new tournaments.
  - Admins can enroll/remove participants before a tournament starts.
  - Automated single-elimination bracket generation with random seeding.
  - Admins can reset a generated bracket if no matches have been played.
- **Match Management**: Admins can declare winners for each match, which automatically advances the winner to the next round.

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
│   │   ├── tournaments.js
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

### Application
- `PROXY_PORT`: The port on your host machine that the application will be accessible from (defaults to `80`).
- `SESSION_SECRET`: A long, random string used to secure user sessions.
- `ADMIN_USER`: The username for the default administrator account created on first startup.
- `ADMIN_PASSWORD`: The password for the default administrator account.

### LDAP (Optional)
- `LDAP_URL`: URL of your LDAP server (e.g., `ldap://your.ldap.server`).
- `LDAP_BIND_DN`: The Distinguished Name (DN) for binding to the LDAP server.
- `LDAP_BIND_PASSWORD`: The password for the bind DN.
- `LDAP_SEARCH_BASE`: The base DN to search for users.
- `LDAP_SEARCH_FILTER`: The filter to find a user by their username.

## Future Improvements
- **User Self-Enrollment**: Allow logged-in users to enroll themselves in upcoming tournaments.
- **Real-time Updates**: Implement WebSockets to provide live updates for brackets and leaderboards.
- **UI/UX Enhancements**: Improve the visual design, add animations, and create a more polished user experience.
- **Tournament Creation Form**: Build a dedicated UI for admins to create new tournaments instead of relying on database seeding.