#!/bin/bash

# Navigate to the application directory
cd "$(dirname "$0")"

# Check if server is already running on port 5001
if lsof -Pi :5001 -sTCP:LISTEN -t >/dev/null 2>&1 ; then
    echo "Server is already running"
else
    echo "Starting server..."
    # Start the server in the background
    ./start.sh > /dev/null 2>&1 &
    # Wait a moment for server to start
    sleep 2
fi

# Open Chrome to the tracker URL
open -a "Google Chrome" http://localhost:5001

echo "Dave's Project Tracker launched!"
