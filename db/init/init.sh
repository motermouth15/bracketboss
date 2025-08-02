#!/bin/bash
# This script is executed when the database container is first created to ensure
# the application user has the correct authentication plugin.
set -e

# The official mysql image entrypoint already creates the database and user
# using the MYSQL_DATABASE, MYSQL_USER, and MYSQL_PASSWORD variables.
# We just need to ensure the user is using the correct authentication method.
mysql -u root -p"${MYSQL_ROOT_PASSWORD}" <<-EOSQL
    -- Alter the user created by the entrypoint to use the native password plugin
    -- for better compatibility with many clients.
    ALTER USER '${MYSQL_USER}'@'%' IDENTIFIED WITH mysql_native_password BY '${MYSQL_PASSWORD}';
    FLUSH PRIVILEGES;
EOSQL
