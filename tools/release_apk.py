#!/usr/bin/env python3
"""Publish a built CAPReview APK as a GitHub Release asset.

Reads version / versionCode from `mobile/app.json`, creates (or updates) the
GitHub release for a tag such as `v1.5.1`, and uploads the APK with size and
SHA-256 details in the release notes.

Authentication: `GH_TOKEN` / `GITHUB_TOKEN`, or the existing Git Credential
Manager login for github.com (the token is never printed or written to disk).

Examples:
    python tools/release_apk.py
    python tools/release_apk.py --notes "修正 AI 錯誤訊息顯示"
    python tools/release_apk.py --apk mobile/android/app/build/outputs/apk/release/app-release.apk
    python tools/release_apk.py --tag v1.5.2 --draft
"""

from __future__ import annotations

import argparse
import hashlib
import http.client
import json
import os
import re
import subprocess
import sys
import urllib.error
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path
from typing import NoReturn

sys.stdout.reconfigure(encoding="utf-8")

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_APKS = [
    ROOT / "dist" / "CAPReview-production.apk",
    ROOT / "mobile" / "android" / "app" / "build" / "outputs" / "apk" / "release" / "app-release.apk",
]
API_BASE = "https://api.github.com"
API_VERSION = "2022-11-28"
USER_AGENT = "CAPReview-release-apk"


def fail(message: str) -> NoReturn:
    raise SystemExit(f"錯誤：{message}")


def run_git(*args: str, input_text: str | None = None) -> subprocess.CompletedProcess[str]:
    env = {**os.environ, "GIT_TERMINAL_PROMPT": "0", "GCM_INTERACTIVE": "never"}
    return subprocess.run(
        ["git", "-C", str(ROOT), *args],
        input=input_text,
        text=True,
        capture_output=True,
        encoding="utf-8",
        errors="replace",
        env=env,
    )


def parse_github_repo(remote: str) -> str:
    text = remote.strip()
    match = re.search(r"github\.com[:/]([^/\s]+)/([^/\s]+?)(?:\.git)?/?$", text)
    if not match:
        fail("無法從 git remote 解析 GitHub 儲存庫，請用 --repo OWNER/REPO 指定")
    return f"{match.group(1)}/{match.group(2)}"


def resolve_repo(explicit: str | None) -> str:
    if explicit:
        if not re.fullmatch(r"[^/\s]+/[^/\s]+", explicit):
            fail("--repo 格式需為 OWNER/REPO")
        return explicit
    result = run_git("remote", "get-url", "origin")
    if result.returncode != 0 or not result.stdout.strip():
        fail("找不到 git remote origin，請用 --repo OWNER/REPO 指定")
    return parse_github_repo(result.stdout.strip())


def resolve_token(repo: str) -> str:
    for key in ("GH_TOKEN", "GITHUB_TOKEN"):
        value = os.environ.get(key, "").strip()
        if value:
            return value
    # Git Credential Manager already stores the maintainer's GitHub login.
    result = run_git(
        "credential",
        "fill",
        input_text=f"protocol=https\nhost=github.com\npath={repo}.git\n\n",
    )
    if result.returncode == 0:
        creds = dict(
            line.split("=", 1) for line in result.stdout.splitlines() if "=" in line
        )
        if creds.get("password"):
            return creds["password"]
    # Optional fallback when GitHub CLI is logged in.
    try:
        gh = subprocess.run(
            ["gh", "auth", "token"],
            text=True,
            capture_output=True,
            timeout=15,
        )
        if gh.returncode == 0 and gh.stdout.strip():
            return gh.stdout.strip()
    except (OSError, subprocess.TimeoutExpired):
        pass
    fail("找不到 GitHub 權杖：請設定 GH_TOKEN／GITHUB_TOKEN，或先執行 gh auth login")


def api_request(
    method: str,
    path: str,
    token: str,
    payload: dict | None = None,
    *,
    ok: tuple[int, ...] = (200, 201),
) -> tuple[int, object]:
    url = path if path.startswith("http") else f"{API_BASE}{path}"
    data = None
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION,
        "User-Agent": USER_AGENT,
    }
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=90) as resp:
            body = resp.read().decode("utf-8", errors="replace")
            parsed = json.loads(body) if body else None
            return resp.status, parsed
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8", errors="replace")
        try:
            parsed = json.loads(body) if body else None
        except json.JSONDecodeError:
            parsed = body
        if err.code in ok:
            return err.code, parsed
        detail = ""
        if isinstance(parsed, dict):
            detail = str(parsed.get("message") or "")
        fail(f"GitHub API {method} {path} 回傳 HTTP {err.code}{f'：{detail}' if detail else ''}")
    except urllib.error.URLError as err:
        fail(f"無法連線到 GitHub API：{err.reason}")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as fh:
        for chunk in iter(lambda: fh.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def read_app_version() -> tuple[str, int]:
    config = json.loads((ROOT / "mobile" / "app.json").read_text(encoding="utf-8"))
    expo = config.get("expo", {})
    version = str(expo.get("version") or "").strip()
    version_code = expo.get("android", {}).get("versionCode")
    if not version:
        fail("mobile/app.json 缺少 expo.version")
    return version, int(version_code) if version_code is not None else 0


def resolve_apk(explicit: str | None) -> Path:
    if explicit:
        path = Path(explicit)
        if not path.is_absolute():
            path = (ROOT / path).resolve()
        return path
    for candidate in DEFAULT_APKS:
        if candidate.is_file():
            return candidate
    fail("找不到 APK，請先建置或使用 --apk 指定路徑")


def validate_apk(path: Path) -> None:
    if not path.is_file():
        fail(f"APK 不存在：{path}")
    if path.stat().st_size < 1_000_000:
        fail(f"APK 檔案過小，可能不是完整建置：{path}")
    if not zipfile.is_zipfile(path):
        fail(f"不是有效的 APK/ZIP 檔：{path}")
    with zipfile.ZipFile(path) as archive:
        if "AndroidManifest.xml" not in archive.namelist():
            fail(f"APK 內找不到 AndroidManifest.xml：{path}")


def build_notes(
    version: str,
    version_code: int,
    apk: Path,
    size: int,
    sha256: str,
    custom_notes: str | None,
) -> str:
    lines = [
        f"## CAPReview v{version}",
        "",
        f"- 版本：`{version}`（versionCode `{version_code}`）",
        f"- APK：`{apk.name}`",
        f"- 大小：`{size:,}` bytes",
        f"- SHA-256：`{sha256}`",
        "",
    ]
    if custom_notes and custom_notes.strip():
        lines.extend(["### 更新內容", "", custom_notes.strip(), ""])
    lines.extend(
        [
            "### 安裝方式",
            "",
            "1. 下載下方 APK 檔案。",
            "2. 允許 Android 安裝未知來源的應用程式後開啟安裝。",
            "3. 此 APK 使用本機 release 簽章；若與舊版簽章不同，請先解除安裝舊版。",
            "",
        ]
    )
    return "\n".join(lines)


def find_release(repo: str, tag: str, token: str) -> dict | None:
    page = 1
    while True:
        status, data = api_request(
            "GET",
            f"/repos/{repo}/releases?per_page=100&page={page}",
            token,
        )
        if not isinstance(data, list):
            fail("GitHub Releases 回應格式不正確")
        for release in data:
            if isinstance(release, dict) and release.get("tag_name") == tag:
                return release
        if len(data) < 100:
            return None
        page += 1


def upload_asset(repo: str, release_id: int, token: str, apk: Path, size: int) -> dict:
    name = urllib.parse.quote(apk.name, safe="")
    path = f"/repos/{repo}/releases/{release_id}/assets?name={name}"
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": API_VERSION,
        "User-Agent": USER_AGENT,
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Length": str(size),
    }
    connection = http.client.HTTPSConnection("uploads.github.com", timeout=900)
    try:
        with apk.open("rb") as fh:
            connection.request("POST", path, body=fh, headers=headers)
            response = connection.getresponse()
            raw = response.read().decode("utf-8", errors="replace")
    finally:
        connection.close()
    try:
        data = json.loads(raw) if raw else {}
    except json.JSONDecodeError:
        data = {}
    if response.status != 201:
        detail = data.get("message") if isinstance(data, dict) else ""
        fail(f"上傳 APK 失敗（HTTP {response.status}）{f'：{detail}' if detail else ''}")
    return data


def main() -> None:
    parser = argparse.ArgumentParser(
        description="將建置好的 CAPReview APK 發佈為 GitHub Release 附件"
    )
    parser.add_argument("--apk", help="APK 路徑（預設 dist/CAPReview-production.apk，否則用 Gradle release 輸出）")
    parser.add_argument("--tag", help="Release tag（預設 v<app.json version>，例如 v1.5.1）")
    parser.add_argument("--title", help="Release 標題（預設 CAPReview v<version>）")
    parser.add_argument("--notes", help="更新內容（Markdown）")
    parser.add_argument("--notes-file", help="從 UTF-8 檔案讀取更新內容（Markdown）")
    parser.add_argument("--repo", help="GitHub OWNER/REPO（預設由 git remote origin 推導）")
    parser.add_argument("--draft", action="store_true", help="建立為草稿 Release")
    parser.add_argument("--prerelease", action="store_true", help="標記為 Pre-release")
    parser.add_argument("--no-replace", action="store_true", help="同名 APK 已存在時不要覆蓋，直接失敗")
    parser.add_argument("--move-tag", action="store_true", help="Release 已存在時把 tag 強制移到目前 HEAD（需先推送）")
    parser.add_argument("--dry-run", action="store_true", help="只顯示將發佈的資訊，不呼叫 GitHub API")
    args = parser.parse_args()

    version, version_code = read_app_version()
    tag = (args.tag or f"v{version}").strip()
    if not tag:
        fail("--tag 不可為空")
    title = args.title or f"CAPReview v{version}"
    apk = resolve_apk(args.apk)
    validate_apk(apk)
    size = apk.stat().st_size
    sha256 = sha256_file(apk)
    custom_notes = args.notes
    if args.notes_file:
        custom_notes = (ROOT / args.notes_file).read_text(encoding="utf-8").strip()
    notes = build_notes(version, version_code, apk, size, sha256, custom_notes)
    repo = resolve_repo(args.repo)
    branch_result = run_git("rev-parse", "--abbrev-ref", "HEAD")
    branch = branch_result.stdout.strip() if branch_result.returncode == 0 else "main"
    if not branch or branch == "HEAD":
        branch = "main"

    print(f"儲存庫：{repo}")
    print(f"版本：{version}（versionCode {version_code}）")
    print(f"Tag：{tag}")
    print(f"APK：{apk}（{size:,} bytes）")
    print(f"SHA-256：{sha256}")
    if args.dry_run:
        print("Dry run：不建立 Release、不上傳檔案")
        return

    token = resolve_token(repo)
    existing = find_release(repo, tag, token)
    release_payload = {
        "name": title,
        "body": notes,
        "draft": bool(args.draft),
        "prerelease": bool(args.prerelease),
    }
    if existing:
        release_id = int(existing["id"])
        status, assets_data = api_request(
            "GET",
            f"/repos/{repo}/releases/{release_id}/assets?per_page=100",
            token,
        )
        assets = assets_data if status == 200 and isinstance(assets_data, list) else []
        same_assets = [a for a in assets if isinstance(a, dict) and a.get("name") == apk.name]
        if args.no_replace and same_assets:
            fail(f"Release {tag} 已有同名附件 {apk.name}（--no-replace）")
        status, updated = api_request(
            "PATCH",
            f"/repos/{repo}/releases/{release_id}",
            token,
            release_payload,
        )
        if status != 200 or not isinstance(updated, dict):
            fail("更新 GitHub Release 失敗")
        for asset in same_assets:
            api_request("DELETE", f"/repos/{repo}/releases/assets/{asset['id']}", token, ok=(204,))
        if args.move_tag:
            head_result = run_git("rev-parse", "HEAD")
            head_sha = head_result.stdout.strip()
            if head_result.returncode != 0 or not head_sha:
                fail("無法取得目前 HEAD，不能移動 tag")
            api_request(
                "PATCH",
                f"/repos/{repo}/git/refs/tags/{urllib.parse.quote(tag, safe='')}",
                token,
                {"sha": head_sha, "force": True},
            )
            print(f"已將 tag {tag} 移到 {head_sha[:7]}")
        print(f"更新既有 Release：{updated.get('html_url') or tag}")
    else:
        payload = {
            "tag_name": tag,
            "target_commitish": branch,
            **release_payload,
        }
        status, created = api_request("POST", f"/repos/{repo}/releases", token, payload)
        if status != 201 or not isinstance(created, dict):
            fail("建立 GitHub Release 失敗")
        updated = created
        release_id = int(updated["id"])
        print(f"建立新 Release：{updated.get('html_url') or tag}")

    uploaded = upload_asset(repo, release_id, token, apk, size)
    asset_url = uploaded.get("browser_download_url")
    print(f"已上傳：{apk.name}（{size:,} bytes）")
    if asset_url:
        print(f"下載網址：{asset_url}")
    release_url = updated.get("html_url")
    if release_url:
        print(f"Release：{release_url}")


if __name__ == "__main__":
    main()
