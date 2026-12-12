param(
  [string]$OutDir = "\\Mac\Home\Documents\deepseek-harness\MilitaryHomework\docs\qa\windows-exe",
  [string]$Summary = "C:\Users\$env:USERNAME\Desktop\scenario.json"
)
$ErrorActionPreference = "Stop"
$targets = Invoke-RestMethod -Uri "http://127.0.0.1:9222/json" -TimeoutSec 10
$page = $targets | Where-Object { $_.type -eq "page" -and $_.url -like "file://*" } | Select-Object -First 1
if ($null -eq $page) { "NO_PAGE" | Out-File -Encoding utf8 $Summary; exit 1 }

$ws = New-Object System.Net.WebSockets.ClientWebSocket
$ct = [System.Threading.CancellationToken]::None
$ws.ConnectAsync([Uri]$page.webSocketDebuggerUrl, $ct).Wait(15000)

$script:id = 0
$script:events = New-Object System.Collections.Generic.List[object]
$script:steps = New-Object System.Collections.Generic.List[object]

function Send-Raw([string]$json) {
  $bytes = [System.Text.Encoding]::UTF8.GetBytes($json)
  $seg = New-Object System.ArraySegment[byte] -ArgumentList @(,$bytes)
  $ws.SendAsync($seg, [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $ct).Wait(15000)
}

function Receive-Raw() {
  $ms = New-Object System.IO.MemoryStream
  $buf = New-Object byte[] 65536
  do {
    $seg = New-Object System.ArraySegment[byte] -ArgumentList @(,$buf)
    $res = $ws.ReceiveAsync($seg, $ct).Result
    $ms.Write($buf, 0, $res.Count)
  } while (-not $res.EndOfMessage)
  return [System.Text.Encoding]::UTF8.GetString($ms.ToArray())
}

function Invoke-Cdp([string]$method, $params) {
  $script:id++
  $myId = $script:id
  $cmd = @{ id = $myId; method = $method; params = $params }
  Send-Raw ($cmd | ConvertTo-Json -Compress -Depth 20)
  for ($i = 0; $i -lt 400; $i++) {
    $msg = Receive-Raw
    $obj = $msg | ConvertFrom-Json
    if ($obj.id -eq $myId) { return $obj }
    if ($obj.method) {
      if ($script:events.Count -lt 300) {
        $script:events.Add([pscustomobject]@{ method = $obj.method; params = $obj.params })
      }
    }
  }
  throw "NO_RESPONSE $method"
}

function Eval-Js([string]$expression) {
  $r = Invoke-Cdp "Runtime.evaluate" @{ expression = $expression; returnByValue = $true; awaitPromise = $true }
  if ($r.result.exceptionDetails) { return "JS_EXCEPTION: " + ($r.result.exceptionDetails | ConvertTo-Json -Compress -Depth 10) }
  return [string]$r.result.result.value
}

function Snap() {
  $js = @'
JSON.stringify({
  turn: (document.body.innerText.match(/第\s*(\d+)\s*回合/)||[])[1] || null,
  actions: [...document.querySelectorAll('button[data-testid^="action-"]')].map(e=>e.getAttribute('data-testid')),
  debrief: !!document.querySelector('[data-testid="debrief-page"]'),
  score: (document.querySelector('[data-testid="score-total"]')||{}).textContent || null,
  status: (document.querySelector('[data-testid="save-status"]')||{}).textContent || null,
  errors: window.__t19errors || null,
  save: localStorage.getItem('beishui.save.v1') ? 'has-save' : 'no-save'
})
'@
  return Eval-Js $js
}

function Shot([string]$name) {
  try {
    $r = Invoke-Cdp "Page.captureScreenshot" @{ format = "png" }
    if ($r.result.data) {
      $path = Join-Path $OutDir $name
      [System.IO.File]::WriteAllBytes($path, [Convert]::FromBase64String($r.result.data))
      return "shot:" + $path
    }
    return "shot-empty:" + $name
  } catch {
    return "shot-error:" + $name + ":" + $_.Exception.Message
  }
}

function Step([string]$label, [string]$state) {
  $script:steps.Add([pscustomobject]@{ step = $label; at = (Get-Date).ToString("HH:mm:ss"); state = $state })
  return $state
}

function FirstAction() {
  return Eval-Js "(()=>{const b=[...document.querySelectorAll('button')].find(e=>(e.dataset.testid||'').startsWith('action-')); if(!b) return 'NO_ACTION'; b.click(); return b.dataset.testid;})()"
}

function ScrollBottom() { Eval-Js "window.scrollTo(0, document.body.scrollHeight); 'scrolled-bottom'" | Out-Null }
function ScrollTop() { Eval-Js "window.scrollTo(0, 0); 'scrolled-top'" | Out-Null }

function ClickTestId([string]$tid) {
  return Eval-Js "(()=>{const b=[...document.querySelectorAll('button')].find(e=>e.dataset.testid==='$tid'); if(!b) return 'NO_BUTTON'; b.click(); return 'clicked:$tid';})()"
}

Invoke-Cdp "Page.enable" @{} | Out-Null
Invoke-Cdp "Runtime.enable" @{} | Out-Null
Invoke-Cdp "Log.enable" @{} | Out-Null

$collector = 'window.__t19errors=[];window.addEventListener("error",function(e){window.__t19errors.push({type:"error",message:String(e.message),source:String(e.filename),line:e.lineno,column:e.colno})});window.addEventListener("unhandledrejection",function(e){window.__t19errors.push({type:"rejection",message:String(e.reason&&e.reason.stack||e.reason)})});'
Invoke-Cdp "Page.addScriptToEvaluateOnNewDocument" @{ source = $collector } | Out-Null
Invoke-Cdp "Page.reload" @{ ignoreCache = $false } | Out-Null
Start-Sleep -Seconds 6

Step "boot" (Snap) | Out-Null
Shot "win-02-r1-main.png" | Out-Null

# R1 -> R2 using a real CDP keyboard event (the app binds digit 1/2/3).
Invoke-Cdp "Input.dispatchKeyEvent" @{ type = "keyDown"; key = "1"; code = "Digit1"; windowsVirtualKeyCode = 49; nativeVirtualKeyCode = 49 } | Out-Null
Invoke-Cdp "Input.dispatchKeyEvent" @{ type = "keyUp"; key = "1"; code = "Digit1"; windowsVirtualKeyCode = 49; nativeVirtualKeyCode = 49 } | Out-Null
Start-Sleep -Milliseconds 1200
Step "after-key-1" (Snap) | Out-Null
Shot "win-03-r2-main.png" | Out-Null

# Save at R2.
ScrollBottom
Start-Sleep -Milliseconds 300
ClickTestId "save-button" | Out-Null
Start-Sleep -Milliseconds 600
Step "after-save" (Snap) | Out-Null
Shot "win-04-save-status.png" | Out-Null
ScrollTop

# Advance one turn, then load the R2 save and verify the turn goes back.
FirstAction | Out-Null
Start-Sleep -Milliseconds 1200
Step "after-advance" (Snap) | Out-Null
ClickTestId "load-button" | Out-Null
Start-Sleep -Milliseconds 800
Step "after-load" (Snap) | Out-Null
ScrollBottom
Start-Sleep -Milliseconds 300
Shot "win-05-load-status.png" | Out-Null
ScrollTop

# Play to R12 / early end with the first available order each turn.
for ($i = 0; $i -lt 12; $i++) {
  $s = Snap
  $state = $s | ConvertFrom-Json
  if ($state.debrief) { break }
  if ([int]$state.turn -ge 12) { break }
  FirstAction | Out-Null
  Start-Sleep -Milliseconds 1000
  Step ("turn-" + $state.turn) (Snap) | Out-Null
}

# R12 attribution -> debrief.
$s = Snap
$state = $s | ConvertFrom-Json
if (-not $state.debrief) {
  FirstAction | Out-Null
  Start-Sleep -Milliseconds 1500
  Step "after-attribution" (Snap) | Out-Null
} else {
  Step "already-debrief" (Snap) | Out-Null
}
Shot "win-06-debrief.png" | Out-Null

# Restart from debrief.
ClickTestId "debrief-restart" | Out-Null
Start-Sleep -Milliseconds 1200
Step "after-restart" (Snap) | Out-Null
Shot "win-07-restart.png" | Out-Null

$final = Snap
$result = [pscustomobject]@{
  target = $page.title
  url = $page.url
  steps = $script:steps
  final = ($final | ConvertFrom-Json)
  console_events = $script:events
}
$json = $result | ConvertTo-Json -Depth 12
$desktopSummary = "C:\Users\$env:USERNAME\Desktop\scenario.json"
Set-Content -LiteralPath $desktopSummary -Value $json -Encoding UTF8
"SCENARIO_DONE steps=" + $script:steps.Count + " events=" + $script:events.Count + " out=" + $desktopSummary
