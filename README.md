See [here](https://www.dennis-whalen.com/post/performance-testing/load-testing-with-k6-prometheus-grafana/) for a complete tutorial on how to use this code.

Prometheus steady state count by sceanrio:
```
sort_desc(max by (testid) (timestamp(k6_http_reqs_total)))
sum by (scenario) ( last_over_time(k6_http_reqs_total{testid="run_1754915966857",isSteadyState="true"}[1h]))
````

## Podman on macOS: Docker socket troubleshooting

If you see an error like:

> Cannot connect to the Docker daemon at unix:///var/.../podman-machine-default-api.sock. Is the docker daemon running?

You're likely using Podman. Start the Podman VM so the Docker-compatible API socket is available:

- Start the VM: `podman machine start`
- Verify: `docker ps` (should list containers, via Podman’s socket at /var/run/docker.sock)

Notes:
- On macOS, Podman forwards the Docker API to `/var/run/docker.sock`. You generally do not need to set `DOCKER_HOST`.
- If `DOCKER_HOST` is set in your shell and points to an old path under `/var/folders/...`, unset it to avoid stale-socket errors.
- To auto-start with a UI and metrics, consider Podman Desktop.

After the VM is running, `docker compose up -d` should work as expected.

### Verify local endpoints
- Sample API: http://localhost:3000/health
- Prometheus: http://localhost:9090
- Grafana: http://localhost:3001 (login with admin / admin by default)

### Running k6
The `k6` service is provided but does not run a test by default. To run the main script with Prometheus remote write output:

- Example: `docker compose run --rm k6 run --out experimental-prometheus-rw /scripts/script.js`

This will stream metrics into Prometheus at `http://prometheus:9090/api/v1/write` per the environment configuration.