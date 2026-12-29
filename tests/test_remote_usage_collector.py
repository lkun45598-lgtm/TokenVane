"""Regression tests for the Python 3.8-compatible SSH collector.

Run with python -B -m unittest discover -s tests -p test_remote_usage_collector.py
"""
import importlib.util
import json
import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch


SOURCE = Path(__file__).resolve().parents[1] / "scripts" / "remote_usage_collector.py"
SPEC = importlib.util.spec_from_file_location("collector", SOURCE)
collector = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(collector)


class DiscoveryTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.base = Path(tmp.name).resolve()
        self.home = self.base / "home" / self.base.name
        self.home.mkdir(parents=True)
        self.project = self.base / "experiment"
        self.runs = self.project / "runs"
        self.extra = self.base / "extra"
        self.config = dict(home=str(self.home), projectRoots=[str(self.project)],
                           extraRoots=[str(self.extra)], timezone="Asia/Shanghai")
        env = patch.dict(os.environ, {"CLAUDE_CONFIG_DIR": ""})
        env.start()
        self.addCleanup(env.stop)

    @staticmethod
    def put(path, *rows):
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text("".join(json.dumps(row) + "\n" for row in rows), encoding="utf8")
        return path

    @staticmethod
    def usage(name):
        return dict(timestamp=1778000000, id=name, model="model",
                    usage=dict(input_tokens=10, cache_read_input_tokens=7,
                               cache_creation_input_tokens=3, output_tokens=5))

    def test_classification_does_not_follow_unrelated_links(self):
        class Entry:
            def __init__(self, name, directory):
                self.name, self.directory = name, directory

            def is_dir(self, *, follow_symlinks=True):
                if follow_symlinks:
                    raise AssertionError("looked up the target of " + self.name)
                return self.directory

        with patch.object(collector.os, "scandir") as scan:
            scan.return_value.__enter__.return_value = [
                Entry("era5.nc", False), Entry("usage.jsonl", False),
                Entry("fixtures", True), Entry("mock2", True)]
            self.assertEqual(list(collector.log_candidates(self.runs, True, [])),
                             [self.runs / "usage.jsonl"])
            scan.assert_called_once_with(self.runs)

    def test_log_categories_and_counts_survive_cold_and_warm_scans(self):
        cases = [self.runs / "fno_reconstruction_input" / "nested" / name
                 for name in ("trajectory.jsonl", "analyzer_trajectory.jsonl",
                              "token_usage.jsonl", "usage.jsonl", "api-usage.jsonl")]
        cases += [self.runs / ".claude/projects/s/one.jsonl",
                  self.runs / ".codex/archived_sessions/two.jsonl",
                  self.home / ".codex/sessions/three.jsonl",
                  self.home / ".claude-alt/projects/four.jsonl",
                  self.extra / "fixtures/usage-extra.jsonl"]
        for i, path in enumerate(cases):
            self.put(path, self.usage(str(i)))
        for ignored in ("node_modules", ".git", "fixtures", "input", "mock", "mock2"):
            self.put(self.runs / ignored / "usage.jsonl", self.usage(ignored))
        self.put(self.runs / "other.jsonl", self.usage("ignore"))
        full = collector.collect(self.config)
        self.assertEqual(set(full["files"]), set(map(str, cases)))
        self.assertEqual(full["failedPaths"], [])
        for details in full["files"].values():
            self.assertEqual([r["usage"] for r in details["records"]], [[10, 7, 3, 5]])
        known = {key: value["fingerprint"] for key, value in full["files"].items()}
        warm = collector.collect(dict(self.config, known=known))
        self.assertEqual((warm["files"], warm["filesReused"]), ({}, len(cases)))
        self.put(cases[0], self.usage("0"), self.usage("added"))
        delta = collector.collect(dict(self.config, known=known))
        self.assertEqual(list(delta["files"]), [str(cases[0])])
        self.assertEqual(delta["filesReused"], len(cases) - 1)
        self.assertEqual(len(delta["files"][str(cases[0])]["records"]), 2)

    def test_linked_root_and_log_are_kept_once_without_entering_directory_links(self):
        target = self.put(self.base / "data/actual.log", self.usage("linked"))
        real = self.base / "real"
        real.mkdir()
        self.project.mkdir()
        self.put(self.base / "not-a-root" / "usage.jsonl", self.usage("ignored"))
        try:
            self.runs.symlink_to(real, target_is_directory=True)
            (real / "usage.jsonl").symlink_to(target)
            (real / "trajectory.jsonl").symlink_to(target)
            (real / "alias").symlink_to(self.base / "not-a-root", target_is_directory=True)
            (real / "cycle").symlink_to(real, target_is_directory=True)
            (real / "missing.nc").symlink_to(self.base / "absent")
        except OSError as exc:
            if getattr(exc, "winerror", None) == 1314:
                self.skipTest("Creating local symbolic links requires Windows developer mode")
            raise
        result = collector.collect(self.config)
        self.assertEqual(result["activePaths"], [str(target)])
        self.assertEqual(result["files"][str(target)]["records"][0]["usage"], [10, 7, 3, 5])

    def test_model_response_time_revisits_old_empty_api_cache_and_preserves_cli(self):
        event = dict(kind="model_response", time=1778000000.123, id="event-1",
                     case_id="case", phase_id="stage", response_id="resp_a",
                     usage=dict(input_tokens=37, output_tokens=9, total_tokens=46, requests=1))
        path = self.put(self.runs / "a/trajectory.jsonl", event, event,
                        dict(event, response_id="resp_b", time=1778000001.123))
        cli = self.put(self.home / ".claude/projects/test/log.jsonl", self.usage("cli"))
        known = {str(f): [f.stat().st_mtime_ns, f.stat().st_size, 5] for f in (path, cli)}
        delta = collector.collect(dict(self.config, known=known))
        self.assertEqual(delta["filesReused"], 1)
        self.assertEqual(list(delta["files"]), [str(path)])
        info = delta["files"][str(path)]
        self.assertGreater(info["fingerprint"][2], 5)
        rows = info["records"]
        self.assertEqual([r["id"] for r in rows], ["response:resp_a", "response:resp_b"])
        self.assertEqual([r["timestamp"] for r in rows], [1778000000123, 1778000001123])
        self.assertEqual([r["usage"] for r in rows], [[37, 0, 0, 9]] * 2)
        self.assertTrue(all(r["model"] == "unknown" for r in rows))

    def test_trajectory_without_response_id_uses_run_event_and_exact_time(self):
        event = dict(kind="model_response", time=1778000000.11, id="event-1",
                     case_id="case", phase_id="stage", response_id=None,
                     usage=dict(input_tokens=10, output_tokens=1))
        first = self.put(self.runs / "a/trajectory.jsonl", event, event,
                         dict(event, time=1778000000.12), dict(event, case_id="other"),
                         dict(event, phase_id="other"))
        copy = self.put(self.runs / "b/trajectory.jsonl", event)
        files = collector.collect(self.config)["files"]
        ids = [r["id"] for r in files[str(first)]["records"]]
        self.assertEqual(len(set(ids)), 4)
        self.assertEqual(ids[0], files[str(copy)]["records"][0]["id"])

    def test_existing_timestamps_and_non_usage_events_keep_their_meaning(self):
        event = dict(kind="model_response", time=1778000001, response_id="resp",
                     case_id="case", phase_id="stage", **self.usage("legacy"))
        path = self.put(self.runs / "a/trajectory.jsonl", event,
                        dict(kind="progress", time=1778000001, usage=event["usage"]))
        rows = collector.collect(self.config)["files"][str(path)]["records"]
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["id"], "response:legacy")
        self.assertEqual(rows[0]["timestamp"], 1778000000000)
        self.assertEqual(rows[0]["usage"], [10, 7, 3, 5])

    def test_unreadable_subtree_does_not_hide_other_logs(self):
        good = self.put(self.runs / "other" / "usage.jsonl", self.usage("kept"))
        hidden = self.runs / "blocked"
        hidden.mkdir()
        scan = os.scandir

        def restricted(folder):
            if folder == hidden:
                raise PermissionError
            return scan(folder)

        with patch.object(collector.os, "scandir", restricted):
            result = collector.collect(self.config)
        self.assertEqual(result["activePaths"], [str(good)])
        self.assertTrue(any(str(hidden) in msg for msg in result["warnings"]))


if __name__ == "__main__":
    unittest.main()
