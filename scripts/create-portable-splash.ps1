Add-Type -AssemblyName System.Drawing
$taskRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$taskBuild = Join-Path $taskRoot 'build'
[System.IO.Directory]::CreateDirectory($taskBuild) | Out-Null
$taskBitmap = [System.Drawing.Bitmap]::new(360, 190, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
$taskGraphics = [System.Drawing.Graphics]::FromImage($taskBitmap)
$taskGraphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$taskGraphics.Clear([System.Drawing.ColorTranslator]::FromHtml('#111113'))
$taskBorder = [System.Drawing.Pen]::new([System.Drawing.ColorTranslator]::FromHtml('#343439'))
$taskGraphics.DrawRectangle($taskBorder, 0, 0, 359, 189)
$taskTitle = [System.Drawing.Font]::new('Segoe UI', 20, [System.Drawing.FontStyle]::Bold)
$taskText = [System.Drawing.Font]::new('Segoe UI', 10)
$taskWhite = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#f4f4f5'))
$taskMuted = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#aaaab3'))
$taskAccent = [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml('#82e5b5'))
$taskFormat = [System.Drawing.StringFormat]::new()
$taskFormat.Alignment = [System.Drawing.StringAlignment]::Center
$taskGraphics.DrawString('T Y N', $taskTitle, $taskWhite, [System.Drawing.RectangleF]::new(0, 42, 360, 40), $taskFormat)
$taskGraphics.DrawString('Preparando tu espacio', $taskText, $taskMuted, [System.Drawing.RectangleF]::new(0, 94, 360, 24), $taskFormat)
foreach ($taskX in @(164, 178, 192)) { $taskGraphics.FillEllipse($taskAccent, $taskX, 132, 5, 5) }
$taskBitmap.Save((Join-Path $taskBuild 'portable-splash.bmp'), [System.Drawing.Imaging.ImageFormat]::Bmp)
foreach ($taskResource in @($taskFormat, $taskAccent, $taskMuted, $taskWhite, $taskText, $taskTitle, $taskBorder, $taskGraphics, $taskBitmap)) { $taskResource.Dispose() }
