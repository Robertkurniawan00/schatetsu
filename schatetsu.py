"""
Schatetsu — 1-Click Native Desktop Launcher (PyQt6 + Browser Fallback)
Initializes SQLite schema cleanly, reuses or launches the Go backend server,
and opens Schatetsu — Polyglot Mecha Arena.
"""

import argparse
import os
import sqlite3
import subprocess
import sys
import time
import urllib.request
import webbrowser
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
SERVER_DIR = BASE_DIR / "server"
DB_PATH = BASE_DIR / "db" / "schatetsu.db"
SCHEMA_PATH = BASE_DIR / "db" / "schatetsu_schema.sql"


def init_sqlite_schema() -> None:
    if not SCHEMA_PATH.exists():
        return
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(DB_PATH))
    try:
        conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
        conn.commit()
    finally:
        conn.close()


def is_server_healthy(server_url: str, timeout: float = 1.0) -> bool:
    try:
        with urllib.request.urlopen(f"{server_url}/api/health", timeout=timeout) as resp:
            return resp.status == 200
    except Exception:
        return False


def start_go_server(port: int) -> subprocess.Popen | None:
    exe_path = BASE_DIR / "schatetsu.exe"
    addr = f":{port}"
    if exe_path.exists():
        cmd = [str(exe_path), "-root", str(BASE_DIR), "-addr", addr, "-open=false"]
    else:
        cmd = ["go", "run", ".", "-root", str(BASE_DIR), "-addr", addr, "-open=false"]
    env = os.environ.copy()
    return subprocess.Popen(
        cmd,
        cwd=str(SERVER_DIR),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


def wait_for_server(server_url: str, timeout: float = 12.0) -> bool:
    deadline = time.time() + timeout
    while time.time() < deadline:
        if is_server_healthy(server_url, timeout=0.8):
            return True
        time.sleep(0.25)
    return False


def launch_ui(server_url: str, proc: subprocess.Popen | None) -> int:
    try:
        from PyQt6.QtCore import QUrl
        from PyQt6.QtGui import QIcon
        from PyQt6.QtWebEngineWidgets import QWebEngineView
        from PyQt6.QtWidgets import QApplication, QMainWindow
    except ImportError:
        webbrowser.open(server_url)
        if proc is not None:
            print(f"Schatetsu berjalan di {server_url} (tekan Ctrl+C untuk berhenti).")
            try:
                return proc.wait()
            except KeyboardInterrupt:
                return 0
        return 0

    icon_path = BASE_DIR / "web" / "assets" / "schatetsu.ico"

    class SchatetsuWindow(QMainWindow):
        def __init__(self, server_proc: subprocess.Popen | None):
            super().__init__()
            self.server_proc = server_proc
            self.setWindowTitle("Schatetsu — Polyglot Mecha Arena")
            self.setMinimumSize(1280, 720)
            if icon_path.exists():
                self.setWindowIcon(QIcon(str(icon_path)))
            self.view = QWebEngineView(self)
            self.view.page().windowCloseRequested.connect(self.close)
            self.view.setUrl(QUrl(server_url))
            self.setCentralWidget(self.view)

        def closeEvent(self, event) -> None:
            if self.server_proc and self.server_proc.poll() is None:
                self.server_proc.terminate()
                try:
                    self.server_proc.wait(timeout=3)
                except subprocess.TimeoutExpired:
                    self.server_proc.kill()
            event.accept()

    app = QApplication(sys.argv)
    if icon_path.exists():
        app.setWindowIcon(QIcon(str(icon_path)))
    window = SchatetsuWindow(proc)
    window.showMaximized()
    code = app.exec()
    if proc and proc.poll() is None:
        proc.terminate()
    return code


def main() -> int:
    parser = argparse.ArgumentParser(description="Schatetsu Desktop Launcher")
    parser.add_argument("--port", type=int, default=3001, help="HTTP server port (default: 3001)")
    args = parser.parse_args()
    server_url = f"http://localhost:{args.port}"

    init_sqlite_schema()
    proc: subprocess.Popen | None = None
    if not is_server_healthy(server_url):
        proc = start_go_server(args.port)
        wait_for_server(server_url)

    code = launch_ui(server_url, proc)
    if proc and proc.poll() is None:
        proc.terminate()
    return code


if __name__ == "__main__":
    raise SystemExit(main())
