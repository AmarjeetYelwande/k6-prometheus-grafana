See [here](https://www.dennis-whalen.com/post/performance-testing/load-testing-with-k6-prometheus-grafana/) for a complete tutorial on how to use this code.

Prometheus steady state count by sceanrio:
```
sort_desc(max by (testid) (timestamp(k6_http_reqs_total)))
sum by (scenario) ( last_over_time(k6_http_reqs_total{testid="run_1754915966857",isSteadyState="true"}[1h]))
```