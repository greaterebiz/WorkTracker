#!/usr/bin/osascript

-- Check if server is already running
set serverRunning to false
try
	do shell script "lsof -Pi :5001 -sTCP:LISTEN -t"
	set serverRunning to true
end try

-- Start server if not running
if not serverRunning then
	do shell script "cd /Users/greaterebiz/Applications/DaveProjectTracker && ./start.sh > /tmp/dave_tracker.log 2>&1 &"
	delay 3
end if

-- Open URL using default browser (simpler and more reliable)
do shell script "open http://localhost:5001"
