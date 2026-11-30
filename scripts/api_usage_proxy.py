"""Opt-in local API relay that records usage, never prompts, responses or keys.

Start before the API program and point that program's base_url at this listener.
This does not intercept other traffic or reconstruct unlogged historical calls.
"""
import argparse
import datetime
import http.client
import json
import os
import pathlib
import threading
import urllib.parse
import uuid
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from remote_usage_collector import counters

HOP_HEADERS = {'connection', 'keep-alive', 'proxy-authenticate', 'proxy-authorization', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'host'}


class UsageTracker:
    def __init__(self, model='unknown'):
        self.model = model
        self.response_id = None
        self.usage = [0, 0, 0, 0]
        self.available = False
        self.complete = False
        self.buffer = b''
        self.data = []

    def ingest(self, event):
        if not isinstance(event, dict):
            return
        message = event.get('message') or event.get('response') or event
        if not isinstance(message, dict):
            return
        self.model = message.get('model') or self.model
        self.response_id = message.get('id') or self.response_id
        usage = message.get('usage')
        if isinstance(usage, dict):
            values = counters(usage)
            self.usage = [max(a, b) for a, b in zip(self.usage, values)]
            self.available = True
        if event.get('type') in ('message_stop', 'response.completed'):
            self.complete = True

    def feed(self, chunk):
        self.buffer += chunk
        while b'\n' in self.buffer:
            line, self.buffer = self.buffer.split(b'\n', 1)
            line = line.rstrip(b'\r')
            if line.startswith(b'data:'):
                self.data.append(line[5:].lstrip())
            elif not line:
                value = b'\n'.join(self.data)
                self.data = []
                if value == b'[DONE]':
                    self.complete = True
                else:
                    try: self.ingest(json.loads(value))
                    except (ValueError, UnicodeError): pass
        # Response bodies are never kept as a telemetry log.
        if len(self.buffer) > 8 * 1024 * 1024:
            self.buffer = b''

    def record(self, status, project):
        plain, cached, written, output = self.usage
        return {'type': 'usage_record', 'timestamp': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                'response_id': self.response_id or 'usage-' + uuid.uuid4().hex,
                'model': self.model, 'project': project, 'status': status,
                'complete': self.complete,
                'usage': {'input_tokens': plain, 'cache_read_input_tokens': cached,
                          'cache_creation_input_tokens': written, 'output_tokens': output} if self.available else None}


class UsageServer(ThreadingHTTPServer):
    daemon_threads = True

    def __init__(self, address, upstream, log_dir, project):
        parsed = urllib.parse.urlsplit(upstream)
        if parsed.scheme not in ('http', 'https') or not parsed.hostname or parsed.username or parsed.password or parsed.query or parsed.fragment:
            raise ValueError('upstream must be an HTTP(S) base URL without credentials or query parameters')
        self.upstream = parsed
        self.log_dir = pathlib.Path(log_dir).expanduser()
        self.log_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.project = project
        self.log_lock = threading.Lock()
        super().__init__(address, UsageHandler)

    def write_usage(self, record):
        path = self.log_dir / (record['timestamp'][:10] + '.jsonl')
        value = (json.dumps(record, ensure_ascii=False, separators=(',', ':')) + '\n').encode()
        with self.log_lock:
            fd = os.open(str(path), os.O_APPEND | os.O_CREAT | os.O_WRONLY, 0o600)
            try: os.write(fd, value)
            finally: os.close(fd)


class UsageHandler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass  # The base implementation logs request paths, which may contain secrets.

    def do_GET(self):
        self.relay()

    def do_POST(self):
        self.relay()

    def relay(self):
        if self.headers.get('Transfer-Encoding'):
            self.send_error(400, 'Chunked request bodies are unsupported'); return
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 <= length <= 32 * 1024 * 1024: raise ValueError()
        except ValueError:
            self.send_error(413); return
        body = self.rfile.read(length)
        model = 'unknown'
        try: model = json.loads(body).get('model') or model
        except (ValueError, AttributeError, UnicodeError): pass
        tracker = UsageTracker(model)
        upstream = self.server.upstream
        incoming = urllib.parse.urlsplit(self.path)
        base = upstream.path.rstrip('/')
        path = incoming.path if not base or incoming.path == base or incoming.path.startswith(base + '/') else base + incoming.path
        if incoming.query: path += '?' + incoming.query
        connection_type = http.client.HTTPSConnection if upstream.scheme == 'https' else http.client.HTTPConnection
        connection = connection_type(upstream.hostname, upstream.port, timeout=300)
        headers = {key: value for key, value in self.headers.items() if key.lower() not in HOP_HEADERS}
        headers['Accept-Encoding'] = 'identity'
        headers['Connection'] = 'close'
        sent = False
        status = 502
        metered = self.command == 'POST' and any(endpoint in incoming.path for endpoint in ('/messages', '/chat/completions', '/responses'))
        try:
            connection.request(self.command, path, body=body, headers=headers)
            response = connection.getresponse()
            status = response.status
            self.send_response(status)
            for key, value in response.getheaders():
                if key.lower() not in HOP_HEADERS: self.send_header(key, value)
            self.send_header('Connection', 'close'); self.end_headers(); sent = True
            streaming = 'text/event-stream' in response.getheader('Content-Type', '')
            buffered = bytearray()
            while True:
                chunk = response.read1(65536)
                if not chunk: break
                if streaming: tracker.feed(chunk)
                elif len(buffered) <= 8 * 1024 * 1024: buffered.extend(chunk)
                self.wfile.write(chunk); self.wfile.flush()
            if not streaming:
                try: tracker.ingest(json.loads(buffered)); tracker.complete = True
                except (ValueError, UnicodeError): pass
        except (OSError, http.client.HTTPException):
            if not sent: self.send_error(502, 'Upstream connection failed')
        finally:
            connection.close()
            self.close_connection = True
            if metered: self.server.write_usage(tracker.record(status, self.server.project))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--upstream', default=os.environ.get('TOKEN_USAGE_UPSTREAM') or os.environ.get('ANTHROPIC_BASE_URL') or 'https://api.anthropic.com')
    parser.add_argument('--port', type=int, default=8189)
    parser.add_argument('--log-dir', default='~/.local/share/codex-usage/api')
    parser.add_argument('--project', default=os.getcwd())
    options = parser.parse_args()
    server = UsageServer(('127.0.0.1', options.port), options.upstream, options.log_dir, options.project)
    print('Usage relay listening on http://127.0.0.1:{}'.format(server.server_port), flush=True)
    print('Only programs configured to use this endpoint are measured. Press Ctrl+C to stop.', flush=True)
    try: server.serve_forever()
    except KeyboardInterrupt: pass
    finally: server.server_close()


if __name__ == '__main__':
    main()
