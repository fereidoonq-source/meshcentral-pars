#!/usr/bin/env bash
# Runs on the Docker host with the fixed MeshCentral Compose project.
set -Eeuo pipefail

project=/opt/meshcentral
service=meshcentral
cd "$project"

container="$(docker compose ps -q "$service")"
test -n "$container"
image="$(docker inspect --format '{{.Image}}' "$container")"
docker compose restart "$service"
test "$(docker inspect --format '{{.Image}}' "$container")" = "$image"

for attempt in {1..25}; do
    if docker exec "$container" node -e '
      const https = require("node:https");
      const check = (lang, expected) => new Promise((resolve, reject) => {
        const req = https.get("https://127.0.0.1/?lang=" + lang, {
          rejectUnauthorized: false, timeout: 3500
        }, res => {
          if (res.statusCode !== 200) { res.resume(); return reject(Error("HTTP " + res.statusCode)); }
          let body = "";
          res.setEncoding("utf8");
          res.on("data", chunk => {
            if (body.length + chunk.length > 1024 * 1024) req.destroy(Error("Response limit exceeded"));
            else body += chunk;
          });
          res.on("end", () => body.includes(expected) ? resolve() : reject(Error("Missing login marker for " + lang)));
          res.on("error", reject);
        });
        req.on("timeout", () => req.destroy(Error("Timed out")));
        req.on("error", reject);
      });
      Promise.all([check("en", "Username"), check("fa", "نام کاربری")]).catch(error => {
        console.error(error.message);
        process.exitCode = 1;
      });
    '; then
        printf '%s\n' 'MeshCentral login healthy in English and Persian.'
        exit 0
    fi
    sleep 2
done

printf '%s\n' 'MeshCentral did not pass the post-restart login check.' >&2
exit 1
