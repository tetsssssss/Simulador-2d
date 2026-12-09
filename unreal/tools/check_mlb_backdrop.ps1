param(
  [Parameter(Mandatory=$true)][string]$Baseline,
  [Parameter(Mandatory=$true)][string]$Updated
)
$ErrorActionPreference='Stop'
Add-Type -AssemblyName System.Drawing
foreach ($view in 'oblique','aerial') {
  $tag='mlb-'+$view; $log=Join-Path $Updated ($tag+'.log')
  $mode=if($view -eq 'oblique'){0}else{2}
  foreach($proof in 'SA_MLB_BACKDROP ground=1 behind=73 rejected=0','SA_MLB_MARKS foul=2 boxes=2 bags=3 plate=pentagon',"SA_CAMERA mlb mode=$mode ",'SA_SPATIAL kind=CONTACT state=valid') {
    if(-not (Select-String -Quiet -LiteralPath $log -SimpleMatch $proof)) { throw "Missing $proof in $tag" }
  }
  $a=[Drawing.Bitmap]::new((Join-Path $Baseline ($tag+'.png')))
  $b=[Drawing.Bitmap]::new((Join-Path $Updated ($tag+'.png')))
  try {
    if($a.Width -ne 1280 -or $a.Height -ne 720 -or $b.Width -ne 1280 -or $b.Height -ne 720) { throw 'Use native 1280x720 for both captures' }
    if($view -eq 'oblique'){
      $edge=@(@(5,47,3,23),@(1130,1270,4,30));$field=@(525,930,265,475)
    } else {
      $edge=@(@(2,14,140,275),@(1265,1277,140,275));$field=@(505,780,215,577)
    }
    $old=0; $new=0; $bg=0
    foreach($r in $edge) {
      for($x=$r[0]; $x -le $r[1]; $x+=3){for($y=$r[2]; $y -le $r[3]; $y+=3){
        $p=$a.GetPixel($x,$y);$q=$b.GetPixel($x,$y)
        if([Math]::Max($p.R,[Math]::Max($p.G,$p.B)) -le 12){$old++}
        if([Math]::Max($q.R,[Math]::Max($q.G,$q.B)) -le 12){$new++}
        $bg++
      }}
    }
    $gap=0;$n=0
    for($x=$field[0];$x -le $field[1];$x+=6){for($y=$field[2];$y -le $field[3];$y+=6){
      $p=$a.GetPixel($x,$y);$q=$b.GetPixel($x,$y)
      if($p.G -lt 55 -and $p.R -lt 85){continue}
      $gap+=([Math]::Abs([int]$p.R-$q.R)+[Math]::Abs([int]$p.G-$q.G)+[Math]::Abs([int]$p.B-$q.B))/3.0
      $n++
    }}
    if($old/$bg -lt .65 -or $new/$bg -gt .15) { throw "Backdrop comparison failed: $tag ($old -> $new of $bg)" }
    if($n -lt 100 -or $gap/$n -gt 10) { throw "Diamond color changed in $tag" }
    Write-Output ('MLB {0}: dark perimeter {1:P0} -> {2:P0}; mean RGB delta on sampled field {3:F2}/255' -f $view,($old/$bg),($new/$bg),($gap/$n))
  } finally { $a.Dispose();$b.Dispose() }
}
