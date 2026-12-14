@echo off
rem Recadre deux images dans le dossier images, puis s'efface :
rem  - parlons-lumiere-01.jpg : enleve les bandes noires en haut et en bas (1280 x 672)
rem  - pecha-kucha-ace-2019.jpg : enleve le trait sombre en haut et a droite (1329 x 745)
cd /d "%~dp0images"
powershell -NoProfile -ExecutionPolicy Bypass -Command ^
 "Add-Type -AssemblyName System.Drawing;" ^
 "function Recadrer($f,$x,$y,$w,$h){" ^
 "  $chemin=(Resolve-Path $f).Path; $src=[System.Drawing.Image]::FromFile($chemin);" ^
 "  $bmp=New-Object System.Drawing.Bitmap $w,$h; $g=[System.Drawing.Graphics]::FromImage($bmp);" ^
 "  $g.InterpolationMode='HighQualityBicubic';" ^
 "  $g.DrawImage($src,(New-Object System.Drawing.Rectangle 0,0,$w,$h),(New-Object System.Drawing.Rectangle $x,$y,$w,$h),[System.Drawing.GraphicsUnit]::Pixel);" ^
 "  $g.Dispose(); $src.Dispose();" ^
 "  $enc=[System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq 'image/jpeg' };" ^
 "  $p=New-Object System.Drawing.Imaging.EncoderParameters 1;" ^
 "  $p.Param[0]=New-Object System.Drawing.Imaging.EncoderParameter([System.Drawing.Imaging.Encoder]::Quality,[long]92);" ^
 "  $bmp.Save($chemin,$enc,$p); $bmp.Dispose(); Write-Host ('Recadre : ' + $f) };" ^
 "Recadrer 'parlons-lumiere-01.jpg' 0 24 1280 672;" ^
 "Recadrer 'pecha-kucha-ace-2019.jpg' 0 2 1329 745"
echo.
pause
(goto) 2>nul & del "%~f0"
