import datetime
import importlib.util
import json
import os
import pathlib
import tempfile
import unittest
import gzip
import subprocess
import sys

spec = importlib.util.spec_from_file_location('collector', pathlib.Path(__file__).with_name('remote_usage_collector.py'))
collector = importlib.util.module_from_spec(spec)
spec.loader.exec_module(collector)


class UsageTests(unittest.TestCase):
    def setUp(self):
        self.directory = tempfile.TemporaryDirectory()
        self.addCleanup(self.directory.cleanup)
        self.home = pathlib.Path(self.directory.name)

    def log(self, name, rows):
        path = self.home / name
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text('\n'.join(json.dumps(row) for row in rows) + '\n', encoding='utf8')
        return path

    def test_codex_repeated_totals_do_not_repeat_last_usage(self):
        def event(total, output=10):
            return {'type': 'event_msg', 'timestamp': '2026-11-01T02:00:00Z', 'payload': {'type': 'token_count', 'info': {'total_token_usage': {'input_tokens': total, 'cached_input_tokens': total // 2, 'output_tokens': output}, 'last_token_usage': {'input_tokens': total, 'cached_input_tokens': total // 2, 'output_tokens': output}}}}
        path = self.log('rollout.jsonl', [
            {'type': 'session_meta', 'payload': {'id': 'session', 'cwd': '/project'}},
            {'type': 'turn_context', 'payload': {'model': 'gpt-test'}},
            event(100), event(100), event(160, 30), event(160, 30)])
        records = collector.parse_file(path, 'codex', '/fallback')
        self.assertEqual(len(records), 2)
        self.assertEqual([sum(r['usage'][i] for r in records) for i in range(4)], [80, 80, 0, 30])
        self.assertTrue(all(r['model'] == 'gpt-test' for r in records))

    def test_claude_stream_fragments_keep_final_usage_once(self):
        def event(output):
            return {'type': 'assistant', 'timestamp': '2026-11-01T02:00:00Z', 'cwd': '/project', 'message': {'id': 'msg_1', 'model': 'claude-test', 'usage': {'input_tokens': 5, 'cache_creation_input_tokens': 20, 'cache_read_input_tokens': 100, 'output_tokens': output, 'cache_creation': {'ephemeral_5m_input_tokens': 20}, 'iterations': [{'input_tokens': 5}]}}}
        path = self.log('claude.jsonl', [event(1), event(2), event(30), event(30)])
        records = collector.parse_file(path, 'claude-code', '/fallback')
        self.assertEqual(len(records), 1)
        self.assertEqual(records[0]['usage'], [5, 100, 20, 30])

    def test_request_timestamps_survive_parsing_and_stream_dedup(self):
        rows=[{'type':'assistant','timestamp':stamp,'message':{'id':'same','model':'claude-test','usage':{'input_tokens':5,'output_tokens':output}}} for stamp,output in [('2026-11-01T02:30:00Z',1),('2026-11-01T02:30:02Z',8)]]
        record=collector.parse_file(self.log('timed.jsonl',rows),'claude-code','/p')[0]
        self.assertEqual(record['timestamp'],1793500200000)
        self.assertEqual(record['usage'],[5,0,0,8])
        self.assertEqual(collector.timestamp_ms('2026-11-01T10:30:00+08:00'),record['timestamp'])
        self.assertEqual(collector.timestamp_ms(record['timestamp']),record['timestamp'])

    def test_resumed_log_does_not_rebill_its_existing_cumulative_balance(self):
        rows=[]
        for total,last in [(500,100),(550,50)]:
            rows.append({'type':'event_msg','timestamp':'2026-11-01T02:00:00Z','payload':{'type':'token_count','info':{'total_token_usage':{'input_tokens':total},'last_token_usage':{'input_tokens':last}}}})
        records=collector.parse_file(self.log('resumed.jsonl',rows),'codex','/project')
        self.assertEqual(sum(sum(record['usage']) for record in records),150)

    def test_api_trajectory_and_claude_share_a_dedup_identity(self):
        message = {'id': 'msg_2', 'model': 'claude-test', 'usage': {'input_tokens': 12, 'output_tokens': 7}}
        a = self.log('trajectory.jsonl', [{'event': 'message', 'message_type': 'assistant', 'timestamp': '2026-11-01T02:00:00Z', 'content': message}])
        b = self.log('claude.jsonl', [{'type': 'assistant', 'timestamp': '2026-11-01T02:00:00Z', 'message': message}])
        first = collector.parse_file(a, 'api', '/experiment')[0]
        second = collector.parse_file(b, 'claude-code', '/experiment')[0]
        self.assertEqual(first['id'], second['id'])
        self.assertEqual(collector.merge_record(second, first)['client'], 'claude-code')

    def test_unchanged_files_are_skipped_and_failed_files_do_not_replace_cache(self):
        path = self.log('.claude/projects/project/session.jsonl', [{'type': 'assistant', 'timestamp': '2026-11-01T02:00:00Z', 'message': {'id': 'a', 'model': 'claude-test', 'usage': {'input_tokens': 4, 'output_tokens': 8}}}])
        config = {'home': str(self.home)}
        first = collector.collect(config)
        config['known'] = {key: file['fingerprint'] for key, file in first['files'].items()}
        second = collector.collect(config)
        self.assertEqual(second['filesScanned'], 0)
        self.assertEqual(second['filesReused'], 1)
        path.write_text('{"usage": BROKEN}\n', encoding='utf8')
        third = collector.collect(config)
        self.assertEqual(third['files'], {})
        self.assertEqual(third['failedPaths'], [str(path.resolve())])

    def test_openai_cache_is_part_of_prompt_not_an_extra_count(self):
        self.assertEqual(collector.counters({'prompt_tokens': 100, 'completion_tokens': 20, 'prompt_tokens_details': {'cached_tokens': 70}}), [30, 70, 0, 20])

    def test_explicit_extra_roots_accept_custom_api_log_names(self):
        self.log('custom-events/inference-calls.jsonl', [{'timestamp':'2026-11-01T02:00:00Z','id':'msg_api','model':'claude-test','usage':{'input_tokens':4,'output_tokens':8}}])
        result=collector.collect({'home':str(self.home),'extraRoots':[str(self.home/'custom-events')]})
        records=[record for file in result['files'].values() for record in file['records']]
        self.assertEqual(len(records),1)
        self.assertEqual(records[0]['client'],'api')
        self.assertEqual(records[0]['usage'],[4,0,0,8])

    def test_telemetry_omits_conversation_and_credentials(self):
        path = self.log('.claude/projects/p/log.jsonl', [{'type': 'assistant', 'timestamp': '2026-11-01T02:00:00Z', 'message': {'id': 'a', 'model': 'claude-test', 'content': 'private conversation', 'authorization': 'private credential', 'usage': {'input_tokens': 1, 'output_tokens': 2}}}])
        data = json.dumps(collector.collect({'home': str(self.home)}))
        self.assertNotIn('private conversation', data)
        self.assertNotIn('private credential', data)

    def test_bad_usage_rows_do_not_discard_valid_rows_in_the_same_file(self):
        path=self.log('.claude/projects/p/partial.jsonl',[{'type':'assistant','timestamp':'2026-11-01T02:00:00Z','message':{'id':'valid','model':'claude-test','usage':{'input_tokens':7,'output_tokens':8}}}])
        with path.open('a',encoding='utf-8') as handle:handle.write('{"usage": BROKEN}\n')
        result=collector.collect({'home':str(self.home)})
        recovered=result['files'][str(path.resolve())]
        self.assertEqual(sum(sum(record['usage']) for record in recovered['records']),15)
        self.assertEqual(recovered['malformedRecords'],1)
        self.assertTrue(recovered['partial'])
        self.assertEqual(len(result['warnings']),1)
        self.assertEqual(result['failedPaths'],[])

    def test_claude_profile_backups_are_discovered_and_share_response_ids(self):
        event={'type':'assistant','timestamp':'2026-11-01T02:00:00Z','message':{'id':'same-response','model':'claude-test','usage':{'input_tokens':4,'output_tokens':8}}}
        for profile in ['.claude','.claude_temp','.claude.backup-20260420']:
            self.log(profile+'/projects/p/copy.jsonl',[event])
        result=collector.collect({'home':str(self.home)})
        records=[record for file in result['files'].values() for record in file['records']]
        self.assertEqual(len(records),3)
        self.assertEqual(len(set(record['id'] for record in records)),1)
        self.assertEqual(len(result['roots']),3)

    def test_nested_experiment_claude_logs_are_not_hidden_by_generic_artifacts_dirs(self):
        root=self.home/'experiment'
        self.log('experiment/runs/one/artifacts/.claude/projects/p/session.jsonl',[{'type':'assistant','timestamp':'2026-11-01T02:00:00Z','message':{'id':'nested','model':'claude-test','usage':{'input_tokens':4,'output_tokens':8}}}])
        result=collector.collect({'home':str(self.home),'projectRoots':[str(root)]})
        records=[record for file in result['files'].values() for record in file['records']]
        self.assertEqual(len(records),1)
        self.assertEqual(records[0]['client'],'claude-code')

    def test_compressed_transport_preserves_metadata_and_no_conversation_body(self):
        self.log('.claude/projects/p/session.jsonl',[{'type':'assistant','timestamp':'2026-11-01T02:00:00Z','message':{'id':'gzip-response','model':'claude-test','content':'private body','usage':{'input_tokens':4,'output_tokens':8}}}])
        source="CONFIG="+repr({'home':str(self.home),'compress':True})+'\n'+pathlib.Path(collector.__file__).read_text(encoding='utf-8')
        output=subprocess.check_output([sys.executable,'-c',source])
        self.assertTrue(output.startswith(b'\x1f\x8b'))
        data=gzip.decompress(output)
        self.assertNotIn(b'private body',data)
        result=json.loads(data)
        self.assertEqual(sum(len(file['records']) for file in result['files'].values()),1)

    def test_historical_cache_is_separate_from_dated_request_records(self):
        self.log('.claude/projects/p/log.jsonl',[])
        (self.home/'.claude/stats-cache.json').write_text(json.dumps({'firstSessionDate':'2025-11-01T00:00:00Z','lastComputedDate':'2026-01-01','modelUsage':{'claude-test':{'inputTokens':7,'cacheReadInputTokens':8,'outputTokens':9}}}),encoding='utf-8')
        result=collector.collect({'home':str(self.home)})
        self.assertEqual(result['historicalSummaries'][0]['usage'],[7,8,0,9])
        self.assertEqual(sum(len(file['records']) for file in result['files'].values()),0)

    def test_retained_container_working_directory_does_not_replace_known_host_project(self):
        root=self.home/'experiment'
        self.log('experiment/runs/one/environment/.claude/projects/p/log.jsonl',[{'type':'assistant','cwd':'/benchmark/run/repo','timestamp':'2026-11-01T02:00:00Z','message':{'id':'container-request','model':'claude-test','usage':{'input_tokens':4,'output_tokens':8}}}])
        result=collector.collect({'home':str(self.home),'projectRoots':[str(root)]})
        record=next(record for file in result['files'].values() for record in file['records'])
        self.assertEqual(record['project'],str(root))
        self.assertEqual(record['observedCwd'],'/benchmark/run/repo')


if __name__ == '__main__':
    unittest.main()
