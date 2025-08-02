# Use an official Node.js runtime as a parent image
FROM node:18-alpine

# Set the working directory in the container
WORKDIR /app

# Copy package.json and package-lock.json to the working directory
COPY package*.json ./

# Install any needed packages
RUN npm install

# Install curl, which is required for the healthcheck to work
RUN apk add --no-cache curl

# Bundle app source
COPY . .

# Make port 5000 available to the world outside this container
EXPOSE 5000

# Use the "dev" script from package.json to run the app with nodemon
CMD [ "npm", "run", "dev" ]
