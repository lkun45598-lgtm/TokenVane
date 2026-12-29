"""Read-only, Python 3.8-compatible collector. Stdout contains usage metadata only.

The desktop sends CONFIG and this source over SSH stdin; nothing is installed on
the remote host. Cached fingerprints let subsequent scans skip unchanged files.
"""
import datetime
import hashlib
import gzip
import json
import os
import pathlib
import platform
import time
import sys

VERSION = 1
PARSER_VERSION = 5
API_PARSER_VERSION = 6  # Revisit cached API trajectories, not unrelated CLI sessions.
FIELDS = ('input', 'cached', 'written', 'output')


def number(value):
    return value if isinstance(value, int) and not isinstance(value, bool) and value >= 0 else 0


def timestamp_ms(value):
    try:
        if isinstance(value, (int, float)):
            epoch = value / 1000 if abs(value) > 100_000_000_000 else value
        else:
            epoch = datetime.datetime.fromisoformat(str(value).replace('Z', '+00:00')).timestamp()
        return int(epoch * 1000)
    except (ValueError, TypeError, OverflowError, OSError):
        return None


def date_key(value):
    timestamp = timestamp_ms(value)
    try:
        return time.strftime('%Y-%m-%d', time.localtime(timestamp / 1000)) if timestamp is not None else None
    except (ValueError, OverflowError, OSError):
        return None


def counters(usage, codex=False):
    if codex:
        cached = number(usage.get('cached_input_tokens'))
        written = number(usage.get('cache_write_input_tokens'))
        total_input = number(usage.get('input_tokens'))
        # Codex input already contains its cached portion.
        return [max(0, total_input - cached - written), cached, written,
                number(usage.get('output_tokens'))]
    details = usage.get('prompt_tokens_details') or {}
    if 'prompt_tokens' in usage:
        cached = number(details.get('cached_tokens'))
        return [max(0, number(usage.get('prompt_tokens')) - cached), cached, 0,
                number(usage.get('completion_tokens'))]
    if isinstance(usage.get('input_tokens_details'), dict):
        cached = number(usage['input_tokens_details'].get('cached_tokens'))
        return [max(0, number(usage.get('input_tokens')) - cached), cached, 0, number(usage.get('output_tokens'))]
    # Anthropic's three input counters are disjoint. Nested iterations/cache TTL
    # counters describe the same tokens and must not be added again.
    return [number(usage.get('input_tokens')), number(usage.get('cache_read_input_tokens')),
            number(usage.get('cache_creation_input_tokens')), number(usage.get('output_tokens'))]


def merge_record(previous, current):
    if previous is None:
        return current
    # Stream fragments repeat input counts and update output totals.
    current['usage'] = [max(a, b) for a, b in zip(previous['usage'], current['usage'])]
    if previous['client'] == 'claude-code':
        current['client'] = 'claude-code'
        current['project'] = previous['project']
    current['date'] = min(previous['date'], current['date'])
    timestamps = [r['timestamp'] for r in (previous, current) if r.get('timestamp') is not None]
    if timestamps:
        current['timestamp'] = min(timestamps)
    return current


def parse_file(path, kind, project, diagnostics=None):
    records = {}
    session = path.stem
    model = 'unknown'
    cwd = project
    cumulative = None
    cycle = 0
    invalid = 0
    origin = path.resolve().as_posix()
    project_origin = pathlib.Path(project).resolve().as_posix().rstrip('/') if project else ''
    retained_experiment = bool(project_origin and origin.startswith(project_origin + '/') and ('/runs/' in origin or '/benchmark_integration/' in origin))
    with path.open('rb') as handle:
        for index, line in enumerate(handle):
            # Avoid parsing large conversation/tool payloads that cannot contain usage.
            if not any(key in line for key in (b'"usage"', b'"token_count"', b'"session_meta"', b'"turn_context"', b'"usage_record"')):
                continue
            try:
                row = json.loads(line)
            except (ValueError, UnicodeError):
                if line.endswith(b'\n'):
                    invalid += 1
                continue
            if not isinstance(row, dict):
                continue
            if row.get('type') == 'usage_record' and diagnostics is not None:
                if not isinstance(row.get('usage'), dict):
                    diagnostics['unmeteredRequests'] += 1
                elif row.get('complete') is False:
                    diagnostics['incompleteRequests'] += 1
            payload = row.get('payload') or {}
            if row.get('type') == 'session_meta':
                session = payload.get('id') or session
                cwd = payload.get('cwd') or cwd
                model = payload.get('model') or model
                continue
            if row.get('type') == 'turn_context':
                model = payload.get('model') or model
                cwd = payload.get('cwd') or cwd
                continue
            when = row.get('timestamp') or row.get('ts')
            # Preserve the existing timestamp/ts parsers and their record IDs.
            trajectory = (when is None and kind == 'api' and row.get('kind') == 'model_response'
                          and isinstance(row.get('usage'), dict))
            if trajectory:
                when = row.get('time')
            day = date_key(when)
            if not day:
                continue
            if row.get('type') == 'event_msg' and payload.get('type') == 'token_count':
                info = payload.get('info') or {}
                total = info.get('total_token_usage')
                last = info.get('last_token_usage')
                model = info.get('model') or payload.get('model') or model
                if isinstance(total, dict):
                    now = [number(total.get(key)) for key in ('input_tokens', 'cached_input_tokens', 'cache_write_input_tokens', 'output_tokens')]
                    if cumulative is not None and now == cumulative:
                        continue
                    if cumulative is not None and any(a < b for a, b in zip(now, cumulative)):
                        cycle += 1
                        cumulative = None
                    first_snapshot = cumulative is None
                    delta = [max(a - b, 0) for a, b in zip(now, cumulative or [0, 0, 0, 0])]
                    cumulative = now
                    # A resumed or truncated log can begin with an existing
                    # cumulative balance. Only its reported last call is newly
                    # observed; assigning the whole balance to this date invents
                    # historical activity and double-counts migrated fragments.
                    usage = counters(last, True) if first_snapshot and isinstance(last, dict) else counters(dict(zip(('input_tokens', 'cached_input_tokens', 'cache_write_input_tokens', 'output_tokens'), delta)), True)
                    key = 'codex:{}:{}:{}'.format(session, cycle, ','.join(map(str, now)))
                elif isinstance(last, dict):
                    usage = counters(last, True)
                    key = 'codex:{}:{}'.format(session, row.get('timestamp'))
                else:
                    continue
                client = 'codex'
            elif trajectory:
                # A trajectory's event id is local to a run. Only response
                # ids are global; the same event number recurs across runs.
                usage = counters(row['usage'])
                model = row.get('model') or 'unknown'
                response_id = row.get('response_id') or row.get('request_id')
                if response_id:
                    key = 'response:' + str(response_id)
                elif row.get('case_id') and row.get('phase_id') and row.get('id'):
                    identity = [row['case_id'], row['phase_id'], row['id'], when]
                    encoded = json.dumps(identity, sort_keys=True, separators=(',', ':'))
                    key = 'trajectory:' + hashlib.sha256(encoded.encode('utf-8')).hexdigest()
                else:
                    key = 'log:{}:{}'.format(str(path), index)
                client = 'api'
                cwd = row.get('cwd') or row.get('project') or project
                if isinstance(cwd, dict):
                    cwd = project
            else:
                message = row.get('message')
                if not isinstance(message, dict):
                    message = row.get('response')
                if not isinstance(message, dict) and row.get('event') == 'message' and row.get('message_type') == 'assistant':
                    message = row.get('content')
                if not isinstance(message, dict):
                    message = row
                raw = message.get('usage')
                if not isinstance(raw, dict):
                    continue
                usage = counters(raw)
                model = message.get('model') or row.get('model') or model
                response_id = message.get('id') or row.get('response_id') or row.get('request_id')
                if response_id:
                    key = 'response:' + str(response_id)
                else:
                    # Stable within a log; never merge unrelated calls merely because
                    # their token counts match. A supplied ID enables cross-log dedup.
                    key = 'log:{}:{}'.format(str(path), index)
                client = 'claude-code' if kind == 'claude-code' or isinstance(row.get('message'), dict) and row.get('type') == 'assistant' else 'api'
                cwd = row.get('cwd') or row.get('project') or project
                if isinstance(cwd, dict):
                    cwd = project
            if not any(usage) or str(model).startswith('<'):
                continue
            record = {'id': key, 'date': day, 'timestamp': timestamp_ms(when), 'client': client, 'model': str(model),
                      'project': str(cwd), 'usage': usage}
            # A retained experiment home proves the host project, while a
            # container's shared /benchmark/run/repo does not identify a project.
            workdir = str(cwd)
            if retained_experiment and any(workdir == prefix or workdir.startswith(prefix + '/') for prefix in ('/benchmark', '/workspace', '/app', '/repo')):
                record['observedCwd'] = workdir
                record['project'] = str(project)
            records[key] = merge_record(records.get(key), record)
    if invalid:
        if not records:
            raise ValueError('{} malformed usage records, no valid usage recovered'.format(invalid))
        if diagnostics is not None:
            diagnostics['malformedRecords'] = invalid
            diagnostics['partial'] = True
    return list(records.values())


def log_candidates(root, experiment, warnings):
    # os.walk classifies every symlink by stat'ing its target before yielding
    # filenames. Experiment inputs can point to thousands of cold data files.
    # Open the configured root (it may itself be a link), but never descend
    # through directory links. Only candidate log links need target lookups.
    excluded = {'.git', 'node_modules', '__pycache__', '.venv', 'venv',
                'input', 'public_inputs', 'public-inputs'}
    if experiment:
        excluded.update(('mock', 'mock2', 'fixtures', '__fixtures__'))
    pending = [root]
    while pending:
        folder = pending.pop()
        children, logs = [], []
        try:
            with os.scandir(folder) as entries:
                for entry in entries:
                    try:
                        if entry.is_dir(follow_symlinks=False):
                            if entry.name not in excluded:
                                children.append(entry.name)
                        elif entry.name.endswith('.jsonl'):
                            logs.append(entry.name)
                    except OSError:
                        warnings.append('Cannot inspect {}'.format(entry.path))
        except OSError:
            warnings.append('Cannot enumerate {}'.format(folder))
        # Preserve the deterministic top-down traversal of the old collector.
        pending.extend(folder / name for name in sorted(children, reverse=True))
        for name in sorted(logs):
            yield folder / name


def discover(config):
    found = {}
    roots = []
    warnings = []
    home = pathlib.Path(config.get('home') or pathlib.Path.home())

    def add_root(path, kind, project=None):
        path = pathlib.Path(os.path.expanduser(str(path)))
        if not path.is_dir():
            return
        roots.append(str(path))
        for file in log_candidates(path, kind == 'experiment', warnings):
            name = file.name
            if kind == 'experiment':
                if '/.claude/projects/' in file.as_posix():
                    file_kind = 'claude-code'
                elif '/.codex/sessions/' in file.as_posix() or '/.codex/archived_sessions/' in file.as_posix():
                    file_kind = 'codex'
                elif name in ('trajectory.jsonl', 'analyzer_trajectory.jsonl', 'usage.jsonl', 'token_usage.jsonl', 'api-usage.jsonl'):
                    file_kind = 'api'
                else:
                    continue
            else:
                file_kind = kind
            try:
                resolved = file.resolve()
                if resolved.is_file():
                    found[str(resolved)] = (resolved, file_kind, project or str(path))
            except (OSError, RuntimeError):
                warnings.append('Cannot read {}'.format(file))

    add_root(home / '.codex/sessions', 'codex')
    add_root(home / '.codex/archived_sessions', 'codex')
    add_root(home / '.claude/projects', 'claude-code')
    # Claude profiles and retained migrations can hold years of otherwise
    # invisible history. Only accept a Claude-named root with projects beneath
    # the current user's home; response IDs deduplicate backup copies.
    try:
        for profile in sorted(home.iterdir()):
            if profile.name.startswith(('.claude.', '.claude_', '.claude-')):
                add_root(profile / 'projects', 'claude-code')
    except OSError:
        warnings.append('Cannot enumerate Claude profiles under {}'.format(home))
    configured = os.environ.get('CLAUDE_CONFIG_DIR')
    if configured:
        add_root(pathlib.Path(configured) / 'projects', 'claude-code')
    add_root(home / '.config/claude/projects', 'claude-code')
    add_root(home / '.local/share/codex-usage/api', 'api')
    project_roots = set(config.get('projectRoots', []))
    # Discover retained experiment homes in the current user's own project
    # directories, including renamed/cloned benchmark checkouts.
    user = home.name
    for parent in [home, pathlib.Path('/data') / user, pathlib.Path('/data1/user') / user, pathlib.Path('/mnt/disk_e') / user]:
        if not parent.is_dir():
            continue
        if (parent / 'runs').is_dir():
            project_roots.add(str(parent))
        try:
            for project in parent.iterdir():
                if project.is_dir() and not project.name.startswith('.') and (project / 'runs').is_dir():
                    project_roots.add(str(project))
                if project.is_dir() and (project / 'benchmark_integration').is_dir():
                    add_root(project / 'benchmark_integration', 'experiment', str(project))
        except OSError:
            warnings.append('Cannot enumerate experiment roots under {}'.format(parent))
    for root in sorted(project_roots):
        add_root(pathlib.Path(root) / 'runs', 'experiment', root)
        add_root(pathlib.Path(root) / '.claude/projects', 'claude-code', root)
        add_root(pathlib.Path(root) / '.codex/sessions', 'codex', root)
    for root in config.get('extraRoots', []):
        add_root(root, 'api', root)
    return found, roots, warnings


def historical_summaries(roots):
    summaries = []
    seen = set()
    for root in roots:
        project = pathlib.Path(root)
        if project.name != 'projects':
            continue
        path = project.parent / 'stats-cache.json'
        if not path.is_file() or str(path.resolve()) in seen:
            continue
        seen.add(str(path.resolve()))
        try:
            data = json.loads(path.read_text(encoding='utf-8'))
            end = str(data.get('lastComputedDate') or '')[:10]
            start = str(data.get('firstSessionDate') or '')[:10]
            if not start or not end:
                continue
            for model, usage in (data.get('modelUsage') or {}).items():
                values = [number(usage.get(key)) for key in ('inputTokens','cacheReadInputTokens','cacheCreationInputTokens','outputTokens')]
                if any(values):
                    summaries.append({'path':str(path),'model':model,'periodStart':start,'periodEnd':end,'usage':values})
        except (OSError, ValueError, TypeError, AttributeError):
            continue
    return summaries


def collect(config):
    started = time.monotonic()
    os.environ['TZ'] = config.get('timezone') or 'Asia/Shanghai'
    if hasattr(time, 'tzset'):
        time.tzset()
    found, roots, warnings = discover(config)
    summaries = historical_summaries(roots)
    known = config.get('known') or {}
    changed = {}
    failed = []
    reused = 0
    for key, (path, kind, project) in sorted(found.items()):
        try:
            stat = path.stat()
            version = API_PARSER_VERSION if kind == 'api' else PARSER_VERSION
            fingerprint = [stat.st_mtime_ns, stat.st_size, version]
            if known.get(key) == fingerprint:
                reused += 1
                continue
            diagnostics = {'unmeteredRequests': 0, 'incompleteRequests': 0, 'malformedRecords': 0, 'partial': False}
            records = parse_file(path, kind, project, diagnostics)
            if diagnostics['malformedRecords']:
                warnings.append('{}: {} malformed usage rows; valid rows retained'.format(path, diagnostics['malformedRecords']))
            # If a writer appended mid-scan, do not cache this result as unchanged.
            after = path.stat()
            if after.st_mtime_ns != stat.st_mtime_ns or after.st_size != stat.st_size:
                fingerprint = [0, 0, version]
            changed[key] = dict(diagnostics, fingerprint=fingerprint, records=records)
        except (OSError, ValueError, TypeError) as error:
            failed.append(key)
            warnings.append('{}: {}'.format(path, type(error).__name__))
    return {'version': VERSION, 'host': platform.node(), 'roots': roots, 'files': changed, 'historicalSummaries': summaries,
            'activePaths': list(found), 'failedPaths': failed, 'warnings': warnings[:100],
            'filesScanned': len(changed), 'filesReused': reused,
            'elapsedMs': int((time.monotonic() - started) * 1000),
            'scannedAt': datetime.datetime.now(datetime.timezone.utc).isoformat()}


if __name__ == '__main__':
    config = globals().get('CONFIG', {})
    # Closing the local SSH client need not stop a remote stdin script.
    # Bound this invocation only. Unfinished scans never produce a snapshot.
    if os.name == 'posix' and config.get('timeoutSeconds'):
        import signal
        signal.alarm(config['timeoutSeconds'])
    result = json.dumps(collect(config), ensure_ascii=False, separators=(',', ':'))
    if config.get('compress'):
        sys.stdout.buffer.write(gzip.compress(result.encode('utf-8'), compresslevel=9))
    else:
        print(result)
