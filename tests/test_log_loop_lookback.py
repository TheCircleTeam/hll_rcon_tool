import pytest

from rcon.logs.loop import LogLoop


def test_log_loop_recovers_after_a_gap_and_only_advances_on_success(monkeypatch):
    requests = []
    now = 0

    class LogSource:
        def get_structured_logs(self, since_min_ago):
            requests.append(since_min_ago)
            if now in (0, 47, 92):
                raise ConnectionError

            return {"logs": []}

    loop = object.__new__(LogLoop)
    loop.rcon = LogSource()
    loop._last_successful_poll = None
    monkeypatch.setattr("rcon.logs.loop.time.perf_counter", lambda: now)
    monkeypatch.setattr("rcon.logs.loop.MapsHistory.get_current_map", lambda self: None)

    with pytest.raises(ConnectionError):
        loop.process_logs()
    now = 1
    loop.process_logs()
    now = 46  # Exactly 45 seconds since the first successful fetch.
    loop.process_logs()
    now = 47
    with pytest.raises(ConnectionError):
        loop.process_logs()
    now = 92  # The failed fetch at 47 must not move the recovery threshold.
    with pytest.raises(ConnectionError):
        loop.process_logs()
    now = 96
    loop.process_logs()
    now = 98
    loop.process_logs()

    assert requests == [180, 180, 1, 1, 5, 5, 1]
