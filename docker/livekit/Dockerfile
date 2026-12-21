FROM livekit/livekit-server:v1.9
# Config + entrypoint inject API credentials from the environment at runtime.
# Invoke via sh so the build needs no chmod (works on restricted daemons).
COPY livekit.yaml /etc/livekit/livekit.yaml
COPY entrypoint.sh /entrypoint.sh
USER root
ENTRYPOINT ["/bin/sh", "/entrypoint.sh"]