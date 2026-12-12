param(
  [string]$Mode = "targets",
  [string]$ExprB64 = "",
  [string]$Method = "",
  [string]$ParamsB64 = "",
  [string]$ShotPath = "",
  [string]$OutFile = "C:\\Users\\$env:USERNAME\\Desktop\\cdp-result.txt"
)
$ErrorActionPreference = "Stop"
$targets = Invoke-RestMethod -Uri "http://127.0.0.1:9222/json" -TimeoutSec 10
$page = $targets | Where-Object { $_.type -eq "page" -and $_.url -like "file://*" } | Select-Object -First 1
if ($null -eq $page) { $page = $targets | Where-Object { $_.type -eq "page" } | Select-Object -First 1 }
if ($null -eq $page) { "NO_PAGE" | Out-File -Encoding utf8 $OutFile; exit 1 }

if ($Mode -eq "targets") {
  ($targets | Select-Object type,title,url,webSocketDebuggerUrl | ConvertTo-Json -Depth 4) | Out-File -Encoding utf8 $OutFile
  "TARGETS_OK"; exit 0
}

$ws = New-Object System.Net.WebSockets.ClientWebSocket
$ct = [System.Threading.CancellationToken]::None
$ws.ConnectAsync([Uri]$page.webSocketDebuggerUrl, $ct).Wait(15000)

function Send-Json([string]$json) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $seg = New-Object System.ArraySegment[byte] -ArgumentList @(,$bytes)
  $ws.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $ct).Wait(15000)
}

function Receive-Json() {
  $ms = New-Object System.IO.MemoryStream
  $buf = New-Object byte[] 65536
  do {
    $seg = New-Object System.ArraySegment[byte] -ArgumentList @(,$buf)
    $res = $ws.ReceiveAsync($seg, $ct).Result
    $ms.Write($buf, 0, $res.Count)
  } while (-not $res.EndOfMessage)
  return [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
}

$id = 1
$cmd = @{ id = $id; method = "Runtime.evaluate"; params = @{ returnByValue = $true; awaitPromise = $true } }
if ($Mode -eq "shot") {
  $cmd = @{ id = $id; method = "Page.captureScreenshot"; params = @{ format = "png" } }
} elseif ($Mode -eq "cmd") {
  $p = @{}
  if ($ParamsB64 -ne "") {
    $p = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ParamsB64)) | ConvertFrom-Json
  }
  $cmd = @{ id = $id; method = $Method; params = $p }
} else {
  $expr = [System.Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($ExprB64))
  $cmd.params.expression = $expr
}
Send-Json ($cmd | ConvertTo-Json -Compress -Depth 20)

$response = $null
for ($i = 0; $i -lt 200; $i++) {
  $msg = Receive-Json
  $obj = $msg | ConvertFrom-Json
  if ($obj.id -eq $id) { $response = $obj; break }
}
if ($null -eq $response) { "NO_RESPONSE" | Out-File -Encoding utf8 $OutFile; exit 2 }

if ($Mode -eq "shot") {
  if ($response.result -and $response.result.data) {
    [System.IO.File]::WriteAllBytes($ShotPath, [Convert]::FromBase64String($response.result.data))
    "SHOT_OK " + $ShotPath | Out-File -Encoding utf8 $OutFile
  } else {
    ($response | ConvertTo-Json -Depth 10) | Out-File -Encoding utf8 $OutFile
    exit 3
  }
} else {
  if ($response.result -and $response.result.exceptionDetails) {
    ($response | ConvertTo-Json -Depth 12) | Out-File -Encoding utf8 $OutFile
    exit 4
  }
  if ($response.result -and $response.result.result -and $response.result.result.value -ne $null) {
    [string]$response.result.result.value | Out-File -Encoding utf8 $OutFile
  } elseif ($response.result -and $response.result.result) {
    ($response.result.result | ConvertTo-Json -Depth 12) | Out-File -Encoding utf8 $OutFile
  } else {
    ($response | ConvertTo-Json -Depth 12) | Out-File -Encoding utf8 $OutFile
  }
}
"OK"
