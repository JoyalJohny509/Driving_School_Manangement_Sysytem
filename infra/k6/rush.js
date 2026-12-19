import http from 'k6/http';
import { check } from 'k6';
import { Counter } from 'k6/metrics';

// 7 AM Rush: 500 VUs race to book the EXACT SAME slot at the exact same second.
// Goal: Exactly 1 request returns 201 Created, 499 return 409 Conflict (SLOT_TAKEN), 0 return 5xx.

const createdCount = new Counter('status_201_created');
const conflictCount = new Counter('status_409_conflict');
const serverErrCount = new Counter('status_5xx_error');
const otherCount = new Counter('status_other');

export const options = {
  scenarios: {
    seven_am_rush: {
      executor: 'per-vu-iterations',
      vus: Number(__ENV.VUS || 500),
      iterations: 1,
      maxDuration: '60s',
    },
  },
  thresholds: {
    status_201_created: ['count==1'],
    status_5xx_error: ['count==0'],
    http_req_duration: ['p(95)<5000'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const BOOK_PATH = __ENV.BOOK_PATH || '/api/v1/lessons';

export default function () {
  const headers = { 'Content-Type': 'application/json' };
  if (__ENV.AUTH_TOKEN) {
    headers.Authorization = `Bearer ${__ENV.AUTH_TOKEN}`;
  }

  const payload = JSON.stringify({
    learner_id: __ENV.LEARNER_ID || 'REPLACE_LEARNER_UUID',
    instructor_id: __ENV.INSTRUCTOR_ID || 'REPLACE_INSTRUCTOR_UUID',
    vehicle_id: __ENV.VEHICLE_ID || 'REPLACE_VEHICLE_UUID',
    vehicle_kind: __ENV.VEHICLE_KIND || 'car',
    start_time: __ENV.START_TIME || '2026-12-22T07:00:00+05:30',
    home_pickup: false,
    is_extra_lesson: true,
  });

  const res = http.post(`${BASE_URL}${BOOK_PATH}`, payload, { headers });

  if (res.status === 201) {
    createdCount.add(1);
  } else if (res.status === 409) {
    conflictCount.add(1);
  } else if (res.status >= 500) {
    serverErrCount.add(1);
  } else {
    otherCount.add(1);
  }

  check(res, {
    'status is 201 or 409': (r) => r.status === 201 || r.status === 409,
    'no server error (5xx)': (r) => r.status < 500,
  });
}
