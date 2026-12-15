"""Safe GitHub repository fetcher extracting README content and file extension counts."""

import re
from collections import Counter
from dataclasses import dataclass
from typing import Dict, List, Optional, Tuple
from urllib.parse import urlparse

import httpx
from fastapi import HTTPException, status

from app.core.config import Settings, get_settings

_GITHUB_NAME_RE = re.compile(r"^[A-Za-z0-9_.-]+$")


@dataclass(frozen=True)
class GitHubRepoSnapshot:
    github_url: str
    owner: str
    repo: str
    default_branch: str
    description: str
    readme_text: str
    readme_found: bool
    total_files_scanned: int
    extension_breakdown: Dict[str, int]
    file_paths: List[str]


def parse_github_repo_url(raw_url: str) -> Tuple[str, str]:
    """Validate and extract (owner, repo) strictly from a github.com repository URL."""
    cleaned = (raw_url or "").strip()
    if not cleaned:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="GitHub repository URL is required.")
    if not cleaned.startswith(("https://", "http://")):
        cleaned = f"https://{cleaned}"

    parsed = urlparse(cleaned)
    host = (parsed.hostname or "").lower()
    if host not in {"github.com", "www.github.com"}:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Only github.com repository URLs are supported (e.g., https://github.com/owner/repo).",
        )

    parts = [p for p in parsed.path.strip("/").split("/") if p]
    if len(parts) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid GitHub repository URL. Provide https://github.com/<owner>/<repo>.",
        )

    owner = parts[0]
    repo = parts[1]
    if repo.endswith(".git"):
        repo = repo[:-4]

    if not _GITHUB_NAME_RE.match(owner) or not _GITHUB_NAME_RE.match(repo):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Repository owner or name contains unsupported characters.",
        )
    return owner, repo


def extract_file_extension(path: str) -> str:
    """Extract normalized lowercase extension (or special filename tag) from a repository path."""
    basename = path.rsplit("/", 1)[-1]
    lower_base = basename.lower()
    if lower_base == "dockerfile":
        return ".dockerfile"
    if "." not in basename or (basename.startswith(".") and basename.count(".") == 1):
        return lower_base if lower_base.startswith(".") else "[no-ext]"
    return "." + lower_base.rsplit(".", 1)[-1]


class GitHubRepoInspector:
    """Read-only GitHub REST API client reading README and recursive file extension structure."""

    def __init__(self, settings: Optional[Settings] = None):
        self.settings = settings or get_settings()

    def _headers(self, accept: str = "application/vnd.github+json") -> dict:
        headers = {
            "Accept": accept,
            "User-Agent": "StudentPulse-AI-Project-Evaluator/1.0",
        }
        if self.settings.github_token:
            headers["Authorization"] = f"Bearer {self.settings.github_token}"
        return headers

    def fetch_repository(self, github_url: str) -> GitHubRepoSnapshot:
        owner, repo = parse_github_repo_url(github_url)
        canonical_url = f"https://github.com/{owner}/{repo}"

        try:
            with httpx.Client(timeout=15.0, follow_redirects=True) as client:
                repo_resp = client.get(
                    f"https://api.github.com/repos/{owner}/{repo}",
                    headers=self._headers(),
                )
                if repo_resp.status_code == 404:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail=f"GitHub repository '{owner}/{repo}' was not found or is private.",
                    )
                if repo_resp.status_code == 403:
                    raise HTTPException(
                        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                        detail="GitHub API rate limit reached. Try again shortly or configure GITHUB_TOKEN.",
                    )
                if repo_resp.status_code >= 400:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail=f"Unable to read GitHub repository metadata (HTTP {repo_resp.status_code}).",
                    )

                meta = repo_resp.json()
                default_branch = meta.get("default_branch") or "main"
                description = meta.get("description") or ""

                # Fetch README raw text
                readme_resp = client.get(
                    f"https://api.github.com/repos/{owner}/{repo}/readme",
                    headers=self._headers(accept="application/vnd.github.raw+json"),
                )
                readme_found = readme_resp.status_code == 200
                readme_text = readme_resp.text if readme_found else ""

                # Fetch recursive git tree to read file extensions across repo
                tree_resp = client.get(
                    f"https://api.github.com/repos/{owner}/{repo}/git/trees/{default_branch}",
                    params={"recursive": "1"},
                    headers=self._headers(),
                )
                file_paths: List[str] = []
                ext_counts: Counter = Counter()
                if tree_resp.status_code == 200:
                    for node in tree_resp.json().get("tree", []):
                        if node.get("type") != "blob":
                            continue
                        path = node.get("path", "")
                        if not path:
                            continue
                        # Ignore noisy vendored/lock artifact folders if checked in
                        if any(seg in path.split("/") for seg in ("node_modules", ".git", "__pycache__", ".venv")):
                            continue
                        file_paths.append(path)
                        ext_counts[extract_file_extension(path)] += 1

                sorted_ext_counts = dict(sorted(ext_counts.items(), key=lambda kv: (-kv[1], kv[0])))

                return GitHubRepoSnapshot(
                    github_url=canonical_url,
                    owner=owner,
                    repo=repo,
                    default_branch=default_branch,
                    description=description,
                    readme_text=readme_text[:8000],
                    readme_found=readme_found,
                    total_files_scanned=len(file_paths),
                    extension_breakdown=sorted_ext_counts,
                    file_paths=file_paths[:1000],
                )
        except HTTPException:
            raise
        except httpx.HTTPError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Could not connect to GitHub to inspect repository: {exc}",
            ) from exc
