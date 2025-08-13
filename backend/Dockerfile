# Use an official Node.js runtime as a parent image
FROM node:18-alpine

# Set the working directory in the container
WORKDIR /app

# Copy package.json and package-lock.json to the working directory
COPY package*.json ./

# Install any needed packages
RUN npm install --omit=dev

# Install curl, which is required for the healthcheck to work
RUN apk add --no-cache curl

# Bundle app source
COPY . .

# The port the app will run on inside the container
EXPOSE 5000 

# Use the "start" script from package.json to run the app in production
CMD [ "npm", "start" ]
