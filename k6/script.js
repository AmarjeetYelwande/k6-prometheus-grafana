import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics - these allow us to track specific aspects of our test
export const errorRate = new Rate('errors');              // Tracks percentage of errors
export const responseTime = new Trend('response_time');   // Tracks response time distribution
// Steady-state only counters for stdout summary
export const ssGetUsersCount = new Counter('ss_get_users_count');
export const ssPostUsersCount = new Counter('ss_post_users_count');

const baseUrl = 'http://sample-api:3000';

// Centralize stage durations (in seconds) so we can also derive a "steady" phase marker
const DUR = {
  rampUp: 120,  // 2m ramp up to target VUs
  steady: 180,  // 3m hold
  rampDown: 30, // 30s ramp down
};

// Unique test run id (can override with env TESTID or --tag testid=...)
const TEST_ID = __ENV.TESTID || `run_${Date.now()}`;

const TEST_START_MS = Date.now();
function isSteadyNow() {
  const t = (Date.now() - TEST_START_MS) / 1000; // seconds since test start
  const steadyStart = DUR.rampUp;
  const steadyEnd = steadyStart + DUR.steady;
  return t >= steadyStart && t < steadyEnd;
}

function s(sec) { return `${sec}s`; }

// Split traffic into two independent scenarios with the same ramping pattern
export const options = {
  tags: { testid: TEST_ID },
  scenarios: {
    get_users: {
      executor: 'ramping-vus',
      exec: 'getUser',
      startVUs: 0,
      stages: [
  { duration: s(DUR.rampUp), target: 20 },
  { duration: s(DUR.steady), target: 20 },
  { duration: s(DUR.rampDown), target: 0 },
      ],
      gracefulRampDown: '30s',
    },
    post_users: {
      executor: 'ramping-vus',
      exec: 'createUser',
      startVUs: 0,
      stages: [
  { duration: s(DUR.rampUp), target: 20 },
  { duration: s(DUR.steady), target: 20 },
  { duration: s(DUR.rampDown), target: 0 },
      ],
      gracefulRampDown: '30s',
    },
  },
  thresholds: {
    // Apply thresholds across both scenarios; customize per-scenario with label filters if needed
    http_req_duration: ['p(95)<500'], // 95% of requests must complete in less than 500ms for the test to pass
    http_req_failed: ['rate<0.1'],    // Test fails if more than 10% of requests fail
  },
};

// Scenario 1: GET random user
export function getUser() {
  const res = http.get(
    `${baseUrl}/api/users/${Math.floor(Math.random() * 100)}`,
    { tags: { isSteadyState: String(isSteadyNow()) } }
  );
  check(res, {
    'GET - fetches a random user status is 200': (r) => r.status === 200,
    'GET - fetches a random user response time < 500ms': (r) => r.timings.duration < 500,
  });

  // Track custom metrics for this request
  errorRate.add(res.status !== 200);
  responseTime.add(res.timings.duration);
  // Request count comes from built-in k6_http_reqs_total with isSteadyState tag
  if (isSteadyNow()) ssGetUsersCount.add(1);

  sleep(1);
}

// Scenario 2: POST create user
export function createUser() {
  const res = http.post(
    `${baseUrl}/api/users`,
    JSON.stringify({
      name: `TestUser_${Date.now()}`,
      email: `test_${Date.now()}@example.com`,
    }),
    {
      headers: { 'Content-Type': 'application/json' },
      tags: { isSteadyState: String(isSteadyNow()) },
    }
  );

  check(res, {
    'POST - create new user status is 201': (r) => r.status === 201,
    'POST - create new user response time < 1000ms': (r) => r.timings.duration < 1000,
  });

  errorRate.add(res.status !== 201);
  // Request count comes from built-in k6_http_reqs_total with isSteadyState tag
  if (isSteadyNow()) ssPostUsersCount.add(1);

  sleep(1);
}

// Include per-scenario counts in the stdout summary
import { textSummary } from '/libs/k6-summary.js';
//import { textSummary } from "https://jslib.k6.io/k6-summary/0.0.4/index.js";
export function handleSummary(data) {
  const getCnt = data.metrics.ss_get_users_count?.values?.count || 0;
  const postCnt = data.metrics.ss_post_users_count?.values?.count || 0;
  const lines = [
    '',
    'Steady-state counts:',
    `  ss_get_users_count: ${getCnt}`,
    `  ss_post_users_count: ${postCnt}`,
    '',
  ].join('\n');

  return {
    stdout: lines + textSummary(data, { indent: '  ', enableColors: true }),
  };
}