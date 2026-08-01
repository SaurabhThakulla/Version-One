param(
    [string]$OutputDir = (Join-Path $PSScriptRoot "closed-testing-temp"),
    [string]$IconPath = (Join-Path $PSScriptRoot "..\client-mobile\assets\icon.png")
)

Add-Type -AssemblyName System.Drawing
$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir | Out-Null
}

function New-Brush([string]$Color) {
    [System.Drawing.SolidBrush]::new([System.Drawing.ColorTranslator]::FromHtml($Color))
}

function New-Font([float]$Size, [int]$Style = 0) {
    [System.Drawing.Font]::new("Segoe UI", $Size, [System.Drawing.FontStyle]$Style, [System.Drawing.GraphicsUnit]::Pixel)
}

function Draw-RoundedRect($Graphics, [System.Drawing.Brush]$Brush, [float]$X, [float]$Y, [float]$W, [float]$H, [float]$R) {
    $path = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $d = $R * 2
    $path.AddArc($X, $Y, $d, $d, 180, 90)
    $path.AddArc($X + $W - $d, $Y, $d, $d, 270, 90)
    $path.AddArc($X + $W - $d, $Y + $H - $d, $d, $d, 0, 90)
    $path.AddArc($X, $Y + $H - $d, $d, $d, 90, 90)
    $path.CloseFigure()
    $Graphics.FillPath($Brush, $path)
    $path.Dispose()
}

function Draw-Text($Graphics, [string]$Text, [float]$X, [float]$Y, [float]$W, [float]$H, $Font, [string]$Color, [string]$Align = "Near") {
    $format = [System.Drawing.StringFormat]::new()
    $format.Alignment = [System.Drawing.StringAlignment]::$Align
    $format.LineAlignment = [System.Drawing.StringAlignment]::Near
    $format.Trimming = [System.Drawing.StringTrimming]::EllipsisWord
    $brush = New-Brush $Color
    $Graphics.DrawString($Text, $Font, $brush, [System.Drawing.RectangleF]::new($X, $Y, $W, $H), $format)
    $brush.Dispose()
    $format.Dispose()
}

function Save-AppIcon {
    $source = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $IconPath))
    $bmp = [System.Drawing.Bitmap]::new(512, 512, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.DrawImage($source, 0, 0, 512, 512)
    $bmp.Save((Join-Path $OutputDir "app-icon-512x512.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
    $source.Dispose()
}

function Save-FeatureGraphic {
    $bmp = [System.Drawing.Bitmap]::new(1024, 500, [System.Drawing.Imaging.PixelFormat]::Format24bppRgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

    $bg = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
        [System.Drawing.Rectangle]::new(0, 0, 1024, 500),
        [System.Drawing.ColorTranslator]::FromHtml("#0E8F76"),
        [System.Drawing.ColorTranslator]::FromHtml("#F8FBF7"),
        18
    )
    $g.FillRectangle($bg, 0, 0, 1024, 500)
    $bg.Dispose()

    Draw-RoundedRect $g (New-Brush "#FFFFFF") 56 66 404 368 38
    $icon = [System.Drawing.Image]::FromFile((Resolve-Path -LiteralPath $IconPath))
    $g.DrawImage($icon, 92, 104, 86, 86)
    $icon.Dispose()

    Draw-Text $g "Aurax Fit" 198 111 220 46 (New-Font 38 1) "#121417"
    Draw-Text $g "Track workouts, meals, hydration, and habits" 92 212 320 120 (New-Font 32 1) "#121417"
    Draw-Text $g "Fitness and wellness progress in one free Android app." 92 348 320 56 (New-Font 21 0) "#5F686F"

    Draw-RoundedRect $g (New-Brush "#121417") 548 58 160 364 32
    Draw-RoundedRect $g (New-Brush "#F7FAFA") 560 76 136 328 24
    Draw-RoundedRect $g (New-Brush "#FFFFFF") 578 126 100 92 20
    Draw-RoundedRect $g (New-Brush "#0E8F76") 594 150 12 44 6
    Draw-Text $g "45" 616 144 44 36 (New-Font 28 1) "#121417" "Center"
    Draw-Text $g "min" 616 184 44 24 (New-Font 16 0) "#5F686F" "Center"
    Draw-RoundedRect $g (New-Brush "#FFFFFF") 578 244 100 92 20
    Draw-RoundedRect $g (New-Brush "#2779BD") 594 268 12 44 6
    Draw-Text $g "2.1" 616 262 44 36 (New-Font 26 1) "#121417" "Center"
    Draw-Text $g "L" 616 302 44 24 (New-Font 16 0) "#5F686F" "Center"

    Draw-RoundedRect $g (New-Brush "#121417") 746 86 160 364 32
    Draw-RoundedRect $g (New-Brush "#F7FAFA") 758 104 136 328 24
    Draw-RoundedRect $g (New-Brush "#FFFFFF") 776 154 100 92 20
    Draw-RoundedRect $g (New-Brush "#C26B40") 792 178 12 44 6
    Draw-Text $g "1.8k" 812 172 48 36 (New-Font 25 1) "#121417" "Center"
    Draw-Text $g "cal" 812 212 48 24 (New-Font 16 0) "#5F686F" "Center"
    Draw-RoundedRect $g (New-Brush "#FFFFFF") 776 272 100 92 20
    Draw-RoundedRect $g (New-Brush "#0E8F76") 792 296 12 44 6
    Draw-Text $g "4" 812 290 48 36 (New-Font 28 1) "#121417" "Center"
    Draw-Text $g "habits" 804 330 64 24 (New-Font 15 0) "#5F686F" "Center"

    $bmp.Save((Join-Path $OutputDir "feature-graphic-1024x500.png"), [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
}

Save-AppIcon
Save-FeatureGraphic

$files = @("app-icon-512x512.png", "feature-graphic-1024x500.png") | ForEach-Object {
    $file = Join-Path $OutputDir $_
    $image = [System.Drawing.Image]::FromFile($file)
    $info = [pscustomobject]@{ file = $_; width = $image.Width; height = $image.Height; format = "PNG" }
    $image.Dispose()
    $info
}

$files | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $OutputDir "manifest.json") -Encoding UTF8
$files | Format-Table -AutoSize
