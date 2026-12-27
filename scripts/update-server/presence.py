"""In-memory RP-local foreground session count, behind the existing HTTPS proxy."""

from collections import OrderedDict
from hmac import compare_digest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from threading import BoundedSemaphore, Lock
from time import monotonic
import json
import os
import re


ORIGIN = 'https://sta1n156.github.io'
PING = '/presence/v1/ping'
COUNT = '/presence/v1/count'
SESSION_SHAPE = re.compile(rb'[0-9a-f]{32}')
TOKEN_SHAPE = re.compile(r'[A-Za-z0-9_-]{32,128}')


class ActiveSessions:
    def __init__(self, ttl=180, limit=25_000, clock=monotonic):
        self.ttl, self.limit, self.clock = ttl, limit, clock
        self.sessions = OrderedDict()
        self.lock = Lock()

    def _expire(self, now):
        # A single TTL and monotonic time keep the next deadline at the head.
        while self.sessions and next(iter(self.sessions.values())) <= now:
            self.sessions.popitem(last=False)

    def prune(self):
        with self.lock:
            self._expire(self.clock())

    def report(self, session):
        with self.lock:
            now = self.clock()
            if len(self.sessions) >= self.limit and session not in self.sessions:
                self._expire(now)
                if len(self.sessions) >= self.limit:
                    return False
            self.sessions[session] = now + self.ttl
            self.sessions.move_to_end(session)
            return True

    def count(self):
        with self.lock:
            self._expire(self.clock())
            return {'activeSessions': len(self.sessions), 'windowSeconds': self.ttl}


class PresenceServer(ThreadingHTTPServer):
    request_queue_size = 64

    def __init__(self, port, token, sessions):
        if not TOKEN_SHAPE.fullmatch(token):
            raise ValueError('Set a random RP_PRESENCE_ADMIN_TOKEN before starting the service')
        self.authorization = ('Bearer ' + token).encode('ascii')
        self.sessions = sessions
        self.worker_slots = BoundedSemaphore(24)
        self.prune_at = 0.0
        super().__init__(('127.0.0.1', port), PresenceHandler)

    def process_request(self, request, address):
        if not self.worker_slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, address)
        except BaseException:
            self.worker_slots.release()
            raise

    def process_request_thread(self, request, address):
        try:
            super().process_request_thread(request, address)
        finally:
            self.worker_slots.release()

    def service_actions(self):
        now = monotonic()
        if now >= self.prune_at:
            self.sessions.prune()
            self.prune_at = now + 5

    def handle_error(self, request, address):
        # Do not retain identifiers, addresses or request data in log entries.
        pass


class PresenceHandler(BaseHTTPRequestHandler):
    timeout = 4
    server_version = 'RP-local presence'
    sys_version = ''

    def log_message(self, *args):
        pass

    def reply(self, status, payload=b'', preflight=False):
        self.send_response(status)
        if self.headers.get('Origin') == ORIGIN:
            self.send_header('Access-Control-Allow-Origin', ORIGIN)
        self.send_header('Vary', 'Origin')
        self.send_header('Cache-Control', 'no-store')
        if preflight:
            self.send_header('Access-Control-Allow-Methods', 'GET')
            self.send_header('Access-Control-Allow-Headers', 'Authorization')
        if status != 204:
            self.send_header('Content-Length', str(len(payload)))
        if payload:
            self.send_header('Content-Type', 'application/json')
        self.end_headers()
        if payload:
            self.wfile.write(payload)

    def do_POST(self):
        if self.path != PING:
            return self.reply(404)
        if self.headers.get('Origin') != ORIGIN:
            return self.reply(403)
        if self.headers.get_content_type() != 'text/plain' or self.headers.get('Content-Length') != '32':
            return self.reply(400)
        value = self.rfile.read(32)
        if not SESSION_SHAPE.fullmatch(value):
            return self.reply(400)
        self.reply(204 if self.server.sessions.report(value) else 429)

    def do_GET(self):
        if self.path != COUNT:
            return self.reply(404)
        if self.headers.get('Origin') not in (None, ORIGIN):
            return self.reply(403)
        token = self.headers.get('Authorization', '').encode('latin-1')
        if not compare_digest(token, self.server.authorization):
            return self.reply(401)
        self.reply(200, json.dumps(self.server.sessions.count(), separators=(',', ':')).encode('ascii'))

    def do_OPTIONS(self):
        if self.path != COUNT:
            return self.reply(404)
        if self.headers.get('Origin') != ORIGIN or self.headers.get('Access-Control-Request-Method') != 'GET':
            return self.reply(403)
        self.reply(204, preflight=True)


if __name__ == '__main__':
    with PresenceServer(8791, os.environ.get('RP_PRESENCE_ADMIN_TOKEN', ''), ActiveSessions()) as server:
        server.serve_forever()
