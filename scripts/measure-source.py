"""Count physical source lines and bytes in each complete source archive."""
import argparse
import collections
import json
import zipfile
from pathlib import Path

CODE = set("""
    .ts .tsx .js .jsx .css .mjs .cjs .py .rs .ps1 .sh .html .wxs .sql .swift
    .command .toml .cmd .bat .svelte .vue .m .cpp .scss .go .h .rb .java .kt
    .cs .pl .psm1 .nsh .c .bash .zsh
""".split())


def measure(archive):
    lines = collections.Counter()
    size = 0
    with zipfile.ZipFile(archive) as source:
        for item in source.infolist():
            suffix = Path(item.filename).suffix.lower()
            if not item.is_dir() and suffix in CODE:
                lines[suffix] += len(source.read(item).splitlines())
                size += item.file_size
    return {"lines": sum(lines.values()), "bytes": size, "by_extension": lines}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archives", nargs="+")
    for path in parser.parse_args().archives:
        print(path, json.dumps(measure(path), sort_keys=True))
