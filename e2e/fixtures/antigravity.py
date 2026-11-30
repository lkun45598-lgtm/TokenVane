"""Synthetic protobuf metadata in SQLite, never copied from a real conversation."""
import pathlib
import sqlite3
import sys


def varint(value):
    result = bytearray()
    while value > 127:
        result.append((value & 127) | 128)
        value >>= 7
    result.append(value)
    return bytes(result)


def field(key, value):
    if isinstance(value, str):
        value = value.encode()
    if isinstance(value, int):
        return varint(key << 3) + varint(value)
    return varint((key << 3) | 2) + varint(len(value)) + value


def usage(response, plain, cache, written, output):
    return b''.join(field(k, v) for k, v in [(1, 1319), (2, plain), (3, output), (4, written), (5, cache), (9, 20), (10, output - 20 if output >= 20 else output), (11, response)])


def create(root):
    folder = pathlib.Path(root) / 'conversations'
    folder.mkdir(parents=True, exist_ok=True)
    timestamp = field(1, 1795910400)  # 2026-11-29 UTC
    for name in ('main', 'duplicate-export'):
        path = folder / (name + '.db')
        connection = sqlite3.connect(path)
        connection.executescript('''
            DROP TABLE IF EXISTS steps;
            DROP TABLE IF EXISTS gen_metadata;
            DROP TABLE IF EXISTS trajectory_metadata_blob;
            CREATE TABLE steps(idx INTEGER PRIMARY KEY, metadata BLOB, step_payload BLOB);
            CREATE TABLE gen_metadata(idx INTEGER PRIMARY KEY, data BLOB);
            CREATE TABLE trajectory_metadata_blob(id TEXT PRIMARY KEY, data BLOB);
        ''')
        connection.execute('INSERT INTO trajectory_metadata_blob VALUES(?,?)', ('main', field(7, 'file:///D:/synthetic-project')))
        for index, (model, counts) in enumerate([('claude-fixture', (100, 200, 30, 40)), ('gemini-fixture', (500, 1000, 0, 60))]):
            u = usage('response-' + str(index), *counts)
            chat = field(4, u) + (field(9, field(4, timestamp)) if index else b'') + field(19, model)
            generator = field(1, chat) + field(2, varint(index)) + field(4, 'execution-' + str(index))
            connection.execute('INSERT INTO gen_metadata VALUES(?,?)', (index, generator))
            if index == 0:
                u = usage('response-0', 100, 200, 30, 45)
            metadata = field(1, timestamp) + field(9, u) + field(12, 'execution-' + str(index))
            connection.execute('INSERT INTO steps VALUES(?,?,?)', (index, metadata, b'private conversation body must never be returned'))
        extra = field(1, timestamp) + field(9, usage('step-only', 5, 0, 0, 7)) + field(24, field(8, 'step-fixture'))
        connection.execute('INSERT INTO steps VALUES(?,?,?)', (2, extra, b'ignored'))
        connection.commit()
        connection.close()


if __name__ == '__main__':
    create(sys.argv[1])
