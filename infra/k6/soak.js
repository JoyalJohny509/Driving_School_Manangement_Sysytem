import http from 'k6/http';
import { check, sleep } from 'k6';

// Soak Test: Steady traffic to confirm latency stays flat, memory doesn't leak,
// and PostgreSQL connection count (pg_stat_activity) stays stable.

export const options = {
  stages: [
    { duration: __ENV.RAMP || '15s', target: Number(__ENV.VUS || 30) },
    { duration: __ENV.HOLD || '1m', target: Number(__ENV.VUS || 30) },
    { duration: __ENV.DOWN || '15s', target: 0 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    http_req_duration: ['p(95)<1000'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8000';
const HEALTH_PATH = '/api/v1/health';
const DASHBOARD_PATH = __ENV.DASHBOARD_PATH || '/api/v1/dashboard';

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
      'dashboard is 200': (r) => r.status === 200,
    });
  }

  sleep(0.5);
}
