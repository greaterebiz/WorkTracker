#!/bin/bash
# Start Dave's Project Tracker Flask App

cd "$(dirname "$0")"
echo "Starting Dave's Project Tracker..."
echo "Access the app at: http://localhost:5001"
echo "Press Ctrl+C to stop the server"
echo ""
python3 app.py
