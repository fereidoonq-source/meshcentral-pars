FROM ghcr.io/ylianst/meshcentral@sha256:a2eb6d93a415dac0d1e69f1d6f20dd4ace46b99de75d584559ed9cf223d51113
COPY remove-upstream-update.mjs add-session-gateway.mjs session-gateway.mjs /tmp/
RUN node /tmp/remove-upstream-update.mjs /opt/meshcentral/meshcentral &&     node --check /opt/meshcentral/meshcentral/meshcentral.js &&     node --check /opt/meshcentral/meshcentral/meshuser.js &&     node /tmp/add-session-gateway.mjs /opt/meshcentral/meshcentral && \
    node --check /opt/meshcentral/meshcentral/webserver.js && \
    rm /tmp/remove-upstream-update.mjs /tmp/add-session-gateway.mjs /tmp/session-gateway.mjs
