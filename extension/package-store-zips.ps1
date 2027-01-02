$ErrorActionPreference = "Stop"

$extensionRoot = $PSScriptRoot
$releaseDirectory = Join-Path $extensionRoot "release"
$edgeManifestPath = Join-Path $extensionRoot "manifest.edge.json"
$firefoxManifestPath = Join-Path $extensionRoot "manifest.firefox.json"
$version = (Get-Content -Raw -LiteralPath $edgeManifestPath | ConvertFrom-Json).version
$firefoxVersion = (Get-Content -Raw -LiteralPath $firefoxManifestPath | ConvertFrom-Json).version
if ($firefoxVersion -ne $version) {
  throw "Edge and Firefox manifest versions must match before packaging."
}
$runtimeFiles = @(
  "src\app-bridge.js",
  "src\background.js",
  "src\popup.css",
  "src\popup.html",
  "src\popup.js",
  "src\sanitize.mjs",
  "src\sync.mjs",
  "icons\icon16.png",
  "icons\icon48.png",
  "icons\icon128.png"
)

if (!(Test-Path -LiteralPath $releaseDirectory)) {
  New-Item -ItemType Directory -Path $releaseDirectory | Out-Null
}

Add-Type -AssemblyName System.IO.Compression.FileSystem

$targets = @(
  @{
    Browser = "edge"
    Manifest = $edgeManifestPath
  },
  @{
    Browser = "firefox"
    Manifest = $firefoxManifestPath
  }
)

foreach ($target in $targets) {
  if (!(Test-Path -LiteralPath $target.Manifest)) {
    throw "Missing $($target.Browser) manifest: $($target.Manifest)"
  }

  $archivePath = Join-Path $releaseDirectory "iub-genex-bridge-$($target.Browser)-$version.zip"
  if (Test-Path -LiteralPath $archivePath) {
    throw "Release archive already exists; do not overwrite it. Bump the extension version first: $archivePath"
  }

  $stageDirectory = Join-Path ([System.IO.Path]::GetTempPath()) (
    "iub-genex-bridge-" + [Guid]::NewGuid().ToString("N")
  )

  try {
    New-Item -ItemType Directory -Path $stageDirectory | Out-Null

    foreach ($relativePath in $runtimeFiles) {
      $sourcePath = Join-Path $extensionRoot $relativePath
      $destinationPath = Join-Path $stageDirectory $relativePath
      $destinationDirectory = Split-Path -Parent $destinationPath
      if (!(Test-Path -LiteralPath $destinationDirectory)) {
        New-Item -ItemType Directory -Path $destinationDirectory | Out-Null
      }
      Copy-Item -LiteralPath $sourcePath -Destination $destinationPath
    }

    Copy-Item -LiteralPath $target.Manifest -Destination (Join-Path $stageDirectory "manifest.json")
    [System.IO.Compression.ZipFile]::CreateFromDirectory(
      $stageDirectory,
      $archivePath,
      [System.IO.Compression.CompressionLevel]::Optimal,
      $false
    )
    Write-Output "Created $archivePath"
  }
  finally {
    if (Test-Path -LiteralPath $stageDirectory) {
      Remove-Item -LiteralPath $stageDirectory -Recurse -Force
    }
  }
}
