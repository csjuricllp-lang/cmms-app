import http from 'k6/http';
import { check, sleep } from 'k6';

export const options = {
  vus: 10, 
  duration: '15s',
};

export default function () {
  const url = 'http://localhost:3001/health';

  const res = http.get(url);

  check(res, {
    'is status 200': (r) => r.status === 200,
    'transaction time OK': (r) => r.timings.duration < 200, // Very fast local check
  });

  sleep(1);
}
