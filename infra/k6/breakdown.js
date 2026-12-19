import http from 'k6/http';
import { check, sleep } from 'k6';

// Breakdown Storm: One VU marks a vehicle as broken down (triggering reassignment)
// while 50 concurrent VUs keep searching slots.
// Goal: 0 server 5xx errors and zero double-bookings confirmed by db/verify_integrity.sql.

export const options = {
  scenarios: {
    concurrent_search: {
      executor: 'constant-vus',
      vus: 50,
      duration: '20s',
      exec: 'searchSlots',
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
    http_req_duration: ['p(95)<2000'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const SLOTS_PATH = __ENV.SLOTS_PATH || '/api/v1/slots?date=2026-12-22&vehicle_kind=car';
const BREAKDOWN_PATH =
  __ENV.BREAKDOWN_PATH || `/api/v1/vehicles/${__ENV.VEHICLE_ID || 'REPLACE_VEHICLE_UUID'}/breakdown`;

function authHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  if (__ENV.AUTH_TOKEN) {
    headers.Authorization = `Bearer ${__ENV.AUTH_TOKEN}`;
  }
  return headers;
}

export function searchSlots() {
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
  const res = http.post(`${BASE_URL}${BREAKDOWN_PATH}`, JSON.stringify({}), {
    headers: authHeaders(),
    tags: { endpoint: 'breakdown_reassign' },
  });
  check(res, {
    'breakdown handled without 5xx': (r) => r.status < 500,
    'breakdown returns 200/201/202': (r) => [200, 201, 202].includes(r.status),
  });
}
