#!/bin/sh
set -e

# dbus is required by VS Code / Electron — without it the process hangs silently
export XDG_RUNTIME_DIR=/tmp/xdg-runtime-$(id -u)
mkdir -p "$XDG_RUNTIME_DIR"
chmod 700 "$XDG_RUNTIME_DIR"
export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"
dbus-daemon --session --address="$DBUS_SESSION_BUS_ADDRESS" --fork --nopidfile --syslog-only

# Disable GPU / hardware acceleration — required for Electron in a virtual display
mkdir -p ~/.vscode
echo '{ "disable-hardware-acceleration": true }' > ~/.vscode/argv.json

# Compile + copy test fixtures before running
npm run prepare_integration_tests

# Start Xvfb manually in the background to avoid xvfb-run hang
export DISPLAY=:99
Xvfb :99 -screen 0 1280x1024x24 -nolisten tcp &
XVFBPID=$!

# Wait for Xvfb to be ready by checking the socket file
# (xset is not installed, so we wait for the socket file in /tmp/.X11-unix)
timeout 10 bash -c 'until [ -S /tmp/.X11-unix/X99 ]; do sleep 0.1; done' || {
    echo "Xvfb failed to start"
    kill $XVFBPID
    exit 1
}

# Run integration tests
npm run integration_test
RETVAL=$?

# Cleanup
kill $XVFBPID
exit $RETVAL
