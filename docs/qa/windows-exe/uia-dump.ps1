param(
  [int]$TargetPid = 0,
  [string]$OutFile = "\\Mac\Home\Documents\deepseek-harness\MilitaryHomework\docs\qa\windows-exe\uia-dump.txt"
)
$ErrorActionPreference = "Stop"
Add-Type -AssemblyName UIAutomationClient
Add-Type -AssemblyName UIAutomationTypes

if ($TargetPid -gt 0) {
  $proc = Get-Process -Id $TargetPid
} else {
  $proc = Get-Process | Where-Object { $_.MainWindowHandle -ne 0 -and $_.ProcessName -notmatch 'powershell|cmd|conhost|explorer|WindowsTerminal' } | Sort-Object StartTime -Descending | Select-Object -First 1
}
if ($null -eq $proc) { "NO_WINDOW" | Out-File -Encoding utf8 $OutFile; exit 1 }

$win = [System.Windows.Automation.AutomationElement]::FromHandle($proc.MainWindowHandle)
$lines = New-Object System.Collections.Generic.List[string]
$lines.Add("PROC=" + $proc.ProcessName + " PID=" + $proc.Id + " TITLE=" + $proc.MainWindowTitle)
$lines.Add("WINDOW=" + $win.Current.Name + " CLASS=" + $win.Current.ClassName + " RECT=" + $win.Current.BoundingRectangle)

$all = $win.FindAll([System.Windows.Automation.TreeScope]::Descendants, [System.Windows.Automation.Condition]::TrueCondition)
$lines.Add("COUNT=" + $all.Count)
foreach ($e in $all) {
  try {
    $c = $e.Current
    $r = $c.BoundingRectangle
    $pat = ""
    try {
      $p = $null
      if ($e.TryGetCurrentPattern([System.Windows.Automation.InvokePattern]::Pattern, [ref]$p)) { $pat = "Invoke" }
    } catch {}
    $lines.Add(("{0}`t{1}`t{2}`t{3}`t{4},{5},{6},{7}`t{8}" -f $c.ControlType.ProgrammaticName, $c.Name, $c.AutomationId, $c.IsEnabled, [int]$r.X, [int]$r.Y, [int]$r.Width, [int]$r.Height, $pat))
  } catch {
    $lines.Add("ERR " + $_.Exception.Message)
  }
}
$lines | Out-File -Encoding utf8 $OutFile
"WROTE " + $OutFile + " COUNT=" + $all.Count
