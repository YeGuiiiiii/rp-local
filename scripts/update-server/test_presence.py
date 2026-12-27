from contextlib import contextmanager
from threading import Thread
from urllib.error import HTTPError
from urllib.request import Request, urlopen
import json
import secrets
import unittest

from presence import ActiveSessions, COUNT, ORIGIN, PING, PresenceServer


@contextmanager
def running(sessions, token):
    with PresenceServer(0, token, sessions) as server:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            yield f'http://127.0.0.1:{server.server_port}'
        finally:
            server.shutdown()
            thread.join()


def call(base, path, data=None, origin=ORIGIN, token=None, method=None):
    headers = {} if origin is None else {'Origin': origin}
    if data is not None:
        headers['Content-Type'] = 'text/plain;charset=UTF-8'
    if token:
        headers['Authorization'] = 'Bearer ' + token
    if method == 'OPTIONS':
        headers['Access-Control-Request-Method'] = 'GET'
        headers['Access-Control-Request-Headers'] = 'authorization'
    try:
        response = urlopen(Request(base + path, data=data, headers=headers, method=method), timeout=3)
    except HTTPError as error:
        response = error
    with response:
        return response.code, response.read(), response.headers


class PresenceTests(unittest.TestCase):
    def test_only_authorized_count_exposes_aggregate(self):
        token = secrets.token_urlsafe(32)
        with running(ActiveSessions(), token) as base:
            for bad in (None, 'invalid'):
                self.assertEqual(call(base, COUNT, token=bad)[:2], (401, b''))
            self.assertEqual(call(base, COUNT, token=token, origin='https://other.invalid')[:2], (403, b''))
            status, body, headers = call(base, COUNT, method='OPTIONS')
            self.assertEqual((status, body), (204, b''))
            self.assertEqual(headers['Access-Control-Allow-Origin'], ORIGIN)
            self.assertEqual(headers['Access-Control-Allow-Headers'], 'Authorization')
            session = b'a' * 32
            self.assertEqual(call(base, PING, session, origin='https://other.invalid')[:2], (403, b''))
            self.assertEqual(call(base, PING, session + b' extra')[:2], (400, b''))
            self.assertEqual(call(base, PING, b'Z' * 32)[:2], (400, b''))
            self.assertEqual(call(base, PING, session)[:2], (204, b''))
            self.assertEqual(call(base, PING, session)[:2], (204, b''))
            self.assertEqual(call(base, PING)[:2], (404, b''))
            status, body, headers = call(base, COUNT, token=token)
            self.assertEqual(status, 200)
            self.assertEqual(json.loads(body), {'activeSessions': 1, 'windowSeconds': 180})
            self.assertEqual(headers['Cache-Control'], 'no-store')

    def test_expiry_refresh_capacity_and_no_history(self):
        now = [0]
        sessions = ActiveSessions(limit=2, clock=lambda: now[0])
        self.assertTrue(sessions.report(b'a'))
        self.assertTrue(sessions.report(b'b'))
        self.assertFalse(sessions.report(b'c'))
        now[0] = 120
        self.assertTrue(sessions.report(b'a'))
        now[0] = 180
        self.assertTrue(sessions.report(b'c'))
        self.assertEqual(sessions.count()['activeSessions'], 2)
        now[0] = 300
        sessions.prune()
        self.assertEqual(sessions.count()['activeSessions'], 1)
        now[0] = 360
        self.assertEqual(sessions.count()['activeSessions'], 0)

    def test_service_rejects_missing_or_weak_admin_token(self):
        for token in ('', 'short-token', 'a' * 30 + ' !'):
            with self.subTest(length=len(token)), self.assertRaises(ValueError):
                PresenceServer(0, token, ActiveSessions())
