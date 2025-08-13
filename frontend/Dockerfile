# Use an official Node.js runtime as a parent image
FROM node:18-alpine

# Set the working directory in the container
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies
# Use npm ci for faster, more reliable builds in CI/CD environments.
# It installs dependencies directly from the lock file and ensures a
# clean, consistent state.
RUN npm ci

# Copy the rest of the application's source code
COPY . .

# Make port 3000 available
EXPOSE 3000

# Command to run the app
CMD ["npm", "start"]
