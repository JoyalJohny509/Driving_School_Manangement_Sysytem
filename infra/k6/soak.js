import http from 'k6/http';
import { check, sleep } from 'k6';

// 5-Minute Soak: Steady traffic to confirm latency stays flat, memory doesn't leak,
// and PostgreSQL connection count (pg_stat_activity) stays stable.
//
// Usage:
//   k6 run -e BASE_URL=http://localhost:8000 -e AUTH_TOKEN=... infra/k6/soak.js

export const options = {
  stages: [
    { duration: '30s', target: 50 },
    { duration: '4m', target: 50 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<500'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const HEALTH_PATH = '/health';
const DASHBOARD_PATH = __ENV.DASHBOARD_PATH || '/api/v1/dashboard/summary?range=month';

export default function () {
  const headers = {};
  if (__ENV.AUTH_TOKEN) {
    headers.Authorization = `Bearer ${__ENV.AUTH_TOKEN}`;
  }

  const healthRes = http.get(`${BASE_URL}${HEALTH_PATH}`, { tags: { endpoint: 'health' } });
  check(healthRes, {
    'health is 200': (r) => r.status === 200,
  });

  if (__ENV.AUTH_TOKEN) {
    const dashRes = http.get(`${BASE_URL}${DASHBOARD_PATH}`, {
      headers,
      tags: { endpoint: 'owner_dashboard' },
    });
    check(dashRes, {
      'dashboard no 5xx': (r) => r.status < 500,
    });
  }

  sleep(1);
}
