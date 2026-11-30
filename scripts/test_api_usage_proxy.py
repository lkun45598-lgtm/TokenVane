import http.client
import importlib.util
import json
import pathlib
import tempfile
import threading
import unittest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from api_usage_proxy import UsageServer, UsageTracker


class TrackerTests(unittest.TestCase):
    def test_streamed_anthropic_usage_is_cumulative(self):
        tracker = UsageTracker()
        events = [
            {'type': 'message_start', 'message': {'id': 'msg_1', 'model': 'claude-test', 'usage': {'input_tokens': 3, 'cache_read_input_tokens': 100, 'cache_creation_input_tokens': 20, 'output_tokens': 1}}},
            {'type': 'message_delta', 'usage': {'output_tokens': 40}},
            {'type': 'message_delta', 'usage': {'output_tokens': 45}},
            {'type': 'message_stop'},
        ]
        data = b''.join(('event: event\r\ndata: ' + json.dumps(event) + '\r\n\r\n').encode() for event in events)
        for start in range(0, len(data), 7): tracker.feed(data[start:start+7])
        record = tracker.record(200, '/project')
        self.assertTrue(record['complete'])
        self.assertEqual(record['response_id'], 'msg_1')
        self.assertEqual(record['usage'], {'input_tokens': 3, 'cache_read_input_tokens': 100, 'cache_creation_input_tokens': 20, 'output_tokens': 45})

    def test_missing_usage_is_explicit_instead_of_a_zero_token_claim(self):
        tracker = UsageTracker('claude-test')
        tracker.ingest({'id':'msg_1', 'content': 'text without usage'})
        self.assertIsNone(tracker.record(200,'/project')['usage'])

    def test_openai_usage_and_response_cache(self):
        tracker = UsageTracker()
        tracker.ingest({'id':'chat_1', 'model':'gpt-test', 'usage':{'prompt_tokens':100, 'completion_tokens':20, 'prompt_tokens_details':{'cached_tokens':80}}})
        self.assertEqual(tracker.usage,[20,80,0,20])
        response = UsageTracker()
        response.ingest({'type':'response.completed', 'response':{'id':'resp_1','model':'gpt-test','usage':{'input_tokens':100,'input_tokens_details':{'cached_tokens':60},'output_tokens':30}}})
        self.assertEqual(response.usage,[40,60,0,30])
        self.assertTrue(response.complete)

    def test_relay_preserves_payload_and_headers_but_logs_only_usage(self):
        received = {}
        class Upstream(BaseHTTPRequestHandler):
            def log_message(self,*args): pass
            def do_POST(self):
                received['path']=self.path
                received['key']=self.headers.get('x-api-key')
                received['body']=self.rfile.read(int(self.headers['Content-Length']))
                value=json.dumps({'id':'msg_live','model':'claude-test','content':[{'text':'private answer'}],'usage':{'input_tokens':10,'output_tokens':25}}).encode()
                self.send_response(200); self.send_header('Content-Type','application/json'); self.send_header('Content-Length',str(len(value))); self.end_headers(); self.wfile.write(value)
        with tempfile.TemporaryDirectory() as directory:
            upstream=ThreadingHTTPServer(('127.0.0.1',0),Upstream)
            relay=UsageServer(('127.0.0.1',0),'http://127.0.0.1:{}/v1'.format(upstream.server_port),directory,'/test')
            for server in (upstream,relay): threading.Thread(target=server.serve_forever,daemon=True).start()
            try:
                client=http.client.HTTPConnection('127.0.0.1',relay.server_port,timeout=5)
                body=json.dumps({'model':'claude-test','messages':[{'role':'user','content':'private prompt'}]})
                client.request('POST','/v1/messages',body,{'Content-Type':'application/json','x-api-key':'private-key'})
                response=client.getresponse(); result=json.loads(response.read()); client.close()
                self.assertEqual(result['content'][0]['text'],'private answer')
                self.assertEqual(received['path'],'/v1/messages')
                self.assertEqual(received['key'],'private-key')
                self.assertEqual(received['body'].decode(),body)
                relay.shutdown()  # Ensure the request's finally block has appended its record.
                logs=list(pathlib.Path(directory).glob('*.jsonl'))
                text=''.join(path.read_text() for path in logs)
                self.assertNotIn('private-key',text); self.assertNotIn('private prompt',text); self.assertNotIn('private answer',text)
                self.assertEqual(json.loads(text)['usage']['output_tokens'],25)
            finally:
                upstream.shutdown(); upstream.server_close(); relay.server_close()


if __name__ == '__main__': unittest.main()
