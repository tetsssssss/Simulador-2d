param(
  [Parameter(Mandatory=$true)][string]$Baseline,
  [Parameter(Mandatory=$true)][string]$Updated
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing

foreach ($view in 'wide','oblique') {
  $tag='nhl-'+$view
  $mode=if($view -eq 'wide'){0}else{1}
  $stands=if($view -eq 'wide'){'imported'}else{'procedural'}
  $seatProof=if($view -eq 'wide'){'SA_NHL_BOWL bays=8'}else{'SA_NHL_BOWL procedural fallback'}
  $log=Join-Path $Updated ($tag+'.log')
  foreach ($proof in "SA_NHL_SHELL stands=$stands pieces=63 portals=6 rejected=0", "SA_CAMERA nhl mode=$mode ", $seatProof) {
    if(-not (Select-String -Quiet -LiteralPath $log -SimpleMatch $proof)) { throw "Missing $proof in $tag" }
  }
  if(-not (Select-String -Quiet -LiteralPath $log -Pattern 'SA_NHL_PUCK step=shot .*goalX=-?2712\.7 goalY=0\.0')) {
    throw "No normal shot towards a goal observed in $tag"
  }
  $a=[Drawing.Bitmap]::new((Join-Path $Baseline ($tag+'.png')))
  $b=[Drawing.Bitmap]::new((Join-Path $Updated ($tag+'.png')))
  try {
    if($a.Width -ne 1280 -or $a.Height -ne 720 -or $b.Width -ne 1280 -or $b.Height -ne 720) {
      throw 'Both comparisons require native 1280x720 captures'
    }
    $old=0; $new=0; $bg=0
    for($x=1110; $x -le 1260; $x+=4) {
      for($y=18; $y -le 104; $y+=3) {
        $p=$a.GetPixel($x,$y); $q=$b.GetPixel($x,$y)
        if([Math]::Max($p.R,[Math]::Max($p.G,$p.B)) -le 12){$old++}
        if([Math]::Max($q.R,[Math]::Max($q.G,$q.B)) -le 12){$new++}
        $bg++
      }
    }
    $err=0; $n=0
    for($x=230; $x -le 590; $x+=6) {
      for($y=245; $y -le 460; $y+=6) {
        $p=$a.GetPixel($x,$y); $q=$b.GetPixel($x,$y)
        if($p.R -lt 130 -or $p.G -lt 130 -or $p.B -lt 130){continue}
        $err+=([Math]::Abs([int]$p.R-$q.R)+[Math]::Abs([int]$p.G-$q.G)+[Math]::Abs([int]$p.B-$q.B))/3.0
        $n++
      }
    }
    if($old/$bg -lt .70 -or $new/$bg -gt .15) { throw "Arena void not replaced in $tag ($old -> $new out of $bg)" }
    if($n -lt 100 -or $err/$n -gt 12) { throw "Ice appearance changed in $tag" }
    Write-Output ('NHL {0} / {1}: dark backdrop {2:P0} -> {3:P0}; sampled ice mean RGB delta {4:F2}/255' -f $view,$stands,($old/$bg),($new/$bg),($err/$n))
  } finally { $a.Dispose();$b.Dispose() }
}
