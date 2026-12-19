param(
  [ValidateSet("builder", "worker", "realtime")]
  [string[]]$Services = @("builder", "worker", "realtime"),
  [string]$Tag = "main",
  [string]$Namespace = "luongnguyen1088",
  [string]$Platform = "linux/amd64",
  [switch]$NoPush
)

$ErrorActionPreference = "Stop"

$serviceMap = @{
  builder = @{
    Image = "chatbotx-builder"
    Dockerfile = "./apps/builder/docker/Dockerfile"
    BuildNodeOptions = "--max-old-space-size=4096"
  }
  worker = @{
    Image = "chatbotx-worker"
    Dockerfile = "./apps/worker/docker/Dockerfile"
    BuildNodeOptions = "--max-old-space-size=4096"
  }
  realtime = @{
    Image = "chatbotx-realtime"
    Dockerfile = "./apps/realtime/docker/Dockerfile"
    BuildNodeOptions = "--max-old-space-size=1024"
  }
}

docker info --format "{{.ServerVersion}}" | Out-Null
if ($LASTEXITCODE -ne 0) {
  throw "Docker Desktop is not running. Start Docker Desktop and try again."
}

$repoRoot = Split-Path -Parent $PSScriptRoot
Push-Location $repoRoot
try {
  foreach ($service in $Services) {
    $cfg = $serviceMap[$service]
    $imageTag = "ghcr.io/$Namespace/$($cfg.Image):$Tag"
    Write-Host "==> Building $service -> $imageTag ($Platform)" -ForegroundColor Cyan

    $args = @(
      "buildx", "build",
      "--platform", $Platform,
      "--build-arg", "BUILD_NODE_OPTIONS=$($cfg.BuildNodeOptions)",
      "--build-arg", "LOW_MEMORY_BUILD=0",
      "-f", $cfg.Dockerfile,
      "-t", $imageTag
    )
    if ($NoPush) {
      $args += "--load"
    } else {
      $args += "--push"
    }
    $args += "."

    & docker @args
    if ($LASTEXITCODE -ne 0) {
      throw "Failed to build/push $service (exit $LASTEXITCODE)"
    }
  }
  Write-Host "==> Done!" -ForegroundColor Green
} finally {
  Pop-Location
}
