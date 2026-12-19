import http from 'k6/http';
import { check, sleep } from 'k6';

// Mixed Workload: 200-500 VUs searching free slots, loading learner profiles, and viewing owner dashboard.
// Goal: Measure p95/p99 BEFORE and AFTER P1's indexes and P2's dashboard cache.
//
// Usage:
//   k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=... -e LEARNER_ID=<uuid> infra/k6/mixed.js

export const options = {
  stages: [
    { duration: '20s', target: 100 },
    { duration: '40s', target: 250 },
    { duration: '30s', target: 350 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500', 'p(99)<1200'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const SLOTS_PATH = __ENV.SLOTS_PATH || '/api/v1/office/lessons/free-slots?date=2026-12-21&vehicle_kind=car';
const LEARNER_PATH = __ENV.LEARNER_PATH || `/api/v1/office/learners/${__ENV.LEARNER_ID || 'REPLACE_LEARNER_UUID'}`;
const DASHBOARD_PATH = __ENV.DASHBOARD_PATH || '/api/v1/owner/analytics?range=month';

export default function () {
  const headers = {};
  if (__ENV.AUTH_TOKEN) {
    headers.Authorization = `Bearer ${__ENV.AUTH_TOKEN}`;
  }

  const roll = Math.random();
  let res;

  if (roll < 0.5) {
    res = http.get(`${BASE_URL}${SLOTS_PATH}`, { headers, tags: { endpoint: 'free_slots' } });
  } else if (roll < 0.8) {
    res = http.get(`${BASE_URL}${LEARNER_PATH}`, { headers, tags: { endpoint: 'learner_profile' } });
  } else {
    res = http.get(`${BASE_URL}${DASHBOARD_PATH}`, { headers, tags: { endpoint: 'owner_dashboard' } });
  }

  check(res, {
    'status is 2xx': (r) => r.status >= 200 && r.status < 300,
    'no 5xx error': (r) => r.status < 500,
  });

  sleep(0.3);
}
