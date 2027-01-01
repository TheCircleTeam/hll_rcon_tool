#!/usr/bin/env bash
set -euo pipefail

if [ "${SERVER_NUMBER:-}" != '1' ]; then
    exit 0
fi

rotation_config=/config/default-logrotate.conf
if [ -f /config/logrotate.conf ]; then
    rotation_config=/config/logrotate.conf
fi

# The read-only bind mount retains host ownership; logrotate requires a root-owned config.
rotation_runtime_config=/run/crcon-logrotate.conf
/usr/bin/install -o root -g root -m 0644 "$rotation_config" "$rotation_runtime_config"
/usr/sbin/logrotate "$rotation_runtime_config"
