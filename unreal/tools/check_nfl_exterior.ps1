param(
  [Parameter(Mandatory=$true)][string]$Baseline,
  [Parameter(Mandatory=$true)][string]$Updated
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing

function Sample-Background($bmp, [int]$y0, [int]$y1) {
  $black = 0; $total = 0
  foreach ($bounds in @(@(12,230),@(1050,1265))) {
    for($x=$bounds[0]; $x -le $bounds[1]; $x+=4) {
      for($y=$y0; $y -le $y1; $y+=3) {
        $c=$bmp.GetPixel($x,$y)
        if ([Math]::Max($c.R,[Math]::Max($c.G,$c.B)) -le 12) { $black++ }
        $total++
      }
    }
  }
  return $black / $total
}

foreach ($view in 'wide','aerial') {
  $file = 'nfl-' + $view
  $log = Join-Path $Updated ($file + '.log')
  $camera=if($view -eq 'wide'){0}else{2}
  $sceneReady=Select-String -Quiet -LiteralPath $log -Pattern 'SA_NFL_EXTERIOR sky=1 outside=73 rejected=0'
  $cameraReady=Select-String -Quiet -LiteralPath $log -Pattern "SA_CAMERA nfl mode=$camera "
  if (-not $sceneReady -or -not $cameraReady) { throw ('Scene or camera was not natively verified: '+$view) }
  $before=[Drawing.Bitmap]::new((Join-Path $Baseline ($file+'.png')))
  $after=[Drawing.Bitmap]::new((Join-Path $Updated ($file+'.png')))
  try {
    if ($before.Width -ne 1280 -or $before.Height -ne 720 -or $after.Width -ne 1280 -or $after.Height -ne 720) {
      throw 'Both comparisons require native 1280x720 captures'
    }
    $y0=if($view -eq 'wide'){18}else{2}; $y1=if($view -eq 'wide'){98}else{19}
    $old=Sample-Background $before $y0 $y1; $new=Sample-Background $after $y0 $y1
    if($old -lt .65 -or $new -gt .15) { throw ('Missing visible replacement for black background: '+$view+" old=$old new=$new") }
    $gap=0; $n=0
    for($x=340; $x -le 505; $x+=6) {
      for($y=246; $y -le 415; $y+=6) {
        $a=$before.GetPixel($x,$y);$b=$after.GetPixel($x,$y)
        if ($a.G -lt 1.4*$a.R -or $a.G -lt 1.3*$a.B) {continue}
        $gap += ([Math]::Abs([int]$a.R-$b.R)+[Math]::Abs([int]$a.G-$b.G)+[Math]::Abs([int]$a.B-$b.B))/3.0
        $n++
      }
    }
    if($n -lt 100 -or ($gap/$n) -gt 10) { throw ('Turf appearance changed beyond tolerance: '+$view+" diff="+($gap/$n)) }
    Write-Output ('NFL exterior {0}: dark background {1:P0} -> {2:P0}; mean RGB delta on sampled turf {3:F2} / 255' -f $view,$old,$new,($gap/$n))
  } finally { $before.Dispose();$after.Dispose() }
}
