import http from 'k6/http';
import { check, sleep } from 'k6';

// Mixed Workload: concurrent VUs searching free slots, loading learners, and opening owner dashboard.
// Goal: Measure p95/p99 latency and error rate under realistic mixed load.

export const options = {
  stages: [
    { duration: __ENV.STAGE1 || '10s', target: Number(__ENV.TARGET1 || 50) },
    { duration: __ENV.STAGE2 || '20s', target: Number(__ENV.TARGET2 || 150) },
    { duration: __ENV.STAGE3 || '10s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const SLOTS_PATH = __ENV.SLOTS_PATH || '/api/v1/slots?date=2026-12-22&vehicle_kind=car';
const LEARNERS_PATH = __ENV.LEARNERS_PATH || '/api/v1/learners';
const DASHBOARD_PATH = __ENV.DASHBOARD_PATH || '/api/v1/dashboard';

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
    res = http.get(`${BASE_URL}${LEARNERS_PATH}`, { headers, tags: { endpoint: 'learners' } });
  } else {
    res = http.get(`${BASE_URL}${DASHBOARD_PATH}`, { headers, tags: { endpoint: 'owner_dashboard' } });
  }

  check(res, {
    'status is 2xx': (r) => r.status >= 200 && r.status < 300,
    'no 5xx error': (r) => r.status < 500,
  });

  sleep(0.3);
}
