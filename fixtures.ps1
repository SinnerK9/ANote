$bmp=[Drawing.Bitmap]::new(800,120)
$g=[Drawing.Graphics]::FromImage($bmp)
$g.Clear([Drawing.Color]::White)
$g.DrawString('Reading a printed book',[Drawing.Font]::new('Arial',40),[Drawing.Brushes]::Black,20,20)
$pixels=[byte[]]::new(800*120)
for($y=0;$y -lt 120;$y++){for($x=0;$x -lt 800;$x++){$pixels[$y*800+$x]=$bmp.GetPixel($x,$y).R}}
[IO.File]::WriteAllBytes("$root/scan.raw",$pixels)
$g.Dispose();$bmp.Dispose()
node fixtures.cjs $root
$epub=[IO.Compression.ZipFile]::Open("$root/sources/书籍.epub",[IO.Compression.ZipArchiveMode]::Create)
function Add-BookEntry($name,$text){
    $writer=[IO.StreamWriter]::new($epub.CreateEntry($name).Open())
    $writer.Write($text);$writer.Dispose()
}
Add-BookEntry 'mimetype' 'application/epub+zip'
Add-BookEntry 'META-INF/container.xml' '<container xmlns="urn:oasis:names:tc:opendocument:xmlns:container" version="1.0"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
Add-BookEntry 'book.opf' '<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">test</dc:identifier><dc:title>旅行手记</dc:title><dc:language>zh</dc:language></metadata><manifest><item id="sec" href="1.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="sec"/></spine></package>'
Add-BookEntry '1.xhtml' '<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Test</title></head><body><h1>旅行手记</h1><p>阅读测试</p></body></html>'
$epub.Dispose()
