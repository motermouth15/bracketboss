Tournament Bracket Manager
This is a web-based application for managing office gaming tournaments. It uses a React frontend, a Node.js backend, a MySQL database, and an Nginx reverse proxy, all containerized with Docker Compose.

Project Structure
.
├── backend/
├── frontend/
├── proxy/
├── .env
├── .env.example
├── docker-compose.yml
└── README.md

Getting Started
Clone the repository.

Create an environment file:

Copy the example environment file: cp .env.example .env

Edit the .env file and fill in your desired database credentials. Do not commit the .env file to git.

Create the necessary directories:

mkdir backend frontend proxy

You will need to populate these directories with their respective Dockerfile and application files.

Run the application:

docker-compose up --build

Access the application:

Open your web browser and navigate to http://localhost.

Environment Variables
The following variables need to be set in your .env file:

DB_NAME: The name of the database (e.g., tournament_db).

DB_USER: The username for the backend service to connect to the database.

DB_PASSWORD: The password for the DB_USER.

DB_ROOT_PASSWORD: The root password for the MySQL database instance.

Next Steps
Implement LDAP authentication for user login.

Create the tournament bracket logic.

Build out the admin and user dashboards.

Implement real-time updates using WebSockets.