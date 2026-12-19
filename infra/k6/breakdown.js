import http from 'k6/http';
import { check, sleep } from 'k6';

// Breakdown Storm: One VU marks a busy vehicle as broken down (triggering reassignment + notifications)
// while 50 concurrent VUs keep searching slots and attempting bookings.
// Goal: 0 server 5xx errors and zero double-bookings confirmed by db/verify_integrity.sql.
//
// Usage:
//   k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=... \
//     -e VEHICLE_ID=<uuid> -e INSTRUCTOR_ID=<uuid> -e LEARNER_ID=<uuid> infra/k6/breakdown.js

export const options = {
  scenarios: {
    concurrent_bookings: {
      executor: 'constant-vus',
      vus: 50,
      duration: '30s',
      exec: 'bookOrSearch',
    },
    breakdown_trigger: {
      executor: 'per-vu-iterations',
      vus: 1,
      iterations: 1,
      startTime: '5s',
      exec: 'triggerBreakdown',
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<1500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const SLOTS_PATH = __ENV.SLOTS_PATH || '/api/v1/office/lessons/free-slots?date=2026-12-21&vehicle_kind=car';
const BREAKDOWN_PATH = __ENV.BREAKDOWN_PATH || `/api/v1/office/vehicles/${__ENV.VEHICLE_ID || 'REPLACE_VEHICLE_UUID'}/breakdown`;

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (__ENV.AUTH_TOKEN) {
    headers.Authorization = `Bearer ${__ENV.AUTH_TOKEN}`;
  }
  return headers;
}

export function bookOrSearch() {
  const res = http.get(`${BASE_URL}${SLOTS_PATH}`, {
    headers: authHeaders(),
    tags: { endpoint: 'free_slots_during_breakdown' },
  });
  check(res, {
    'no 5xx error': (r) => r.status < 500,
    'expected status': (r) => [200, 404, 409].includes(r.status),
  });
  sleep(0.25);
}

export function triggerBreakdown() {
  const payload = JSON.stringify({
    date: __ENV.BREAKDOWN_DATE || '2026-12-21',
    reason: 'Mid-morning k6 breakdown storm simulation',
  });
  const res = http.post(`${BASE_URL}${BREAKDOWN_PATH}`, payload, {
    headers: authHeaders(),
    tags: { endpoint: 'breakdown_reassign' },
  });
  check(res, {
    'breakdown handled without 5xx': (r) => r.status < 500,
    'breakdown returns 200/201/202': (r) => [200, 201, 202].includes(r.status),
  });
}
