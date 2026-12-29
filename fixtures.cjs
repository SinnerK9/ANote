const fs=require('fs'),dir=process.argv[2]+'/sources'
fs.mkdirSync(dir)
fs.writeFileSync(dir+'/示例笔记.md','测试知识库。\n\n'+'正文'.repeat(7500))
let pdf='%PDF-1.4\n'
const offsets=[]
function obj(body){
 offsets.push(pdf.length)
 pdf+=offsets.length+' 0 obj\n'+body+'\nendobj\n'
}
obj('<< /Type /Catalog /Pages 2 0 R >>')
obj('<< /Type /Pages /Kids [3 0 R 6 0 R 8 0 R 10 0 R 15 0 R] /Count 5 >>')
obj('<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 480 620] /Contents 5 0 R >>')
obj('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>')
const body='BT /F1 23 Tf 45 515 Td (ANote - The Art of Reading) Tj ET\nBT /F1 15 Tf 45 460 Td (A quiet space for books and ideas.) Tj ET\n'
obj('<< /Length '+body.length+' >>\nstream\n'+body+'endstream')
obj('<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 480 620] /Contents 7 0 R >>')
const second='BT /F1 23 Tf 45 515 Td (Second chapter) Tj ET\n'
obj('<< /Length '+second.length+' >>\nstream\n'+second+'endstream')
obj('<< /Type /Page /Parent 2 0 R /Resources << >> /MediaBox [0 0 480 620] /Contents 9 0 R >>')
const scan='q 420 0 0 63 30 460 cm BI /W 800 /H 120 /BPC 8 /CS /G /F /AHx ID\n'+fs.readFileSync(process.argv[2]+'/scan.raw').toString('hex')+'>\nEI Q\n'
obj('<< /Length '+scan.length+' >>\nstream\n'+scan+'endstream')
obj('<< /Type /Page /Parent 2 0 R /Resources << /Font << /CN 11 0 R >> >> /MediaBox [0 0 480 620] /Contents 13 0 R >>')
obj('<< /Type /Font /Subtype /Type0 /BaseFont /STSong-Light /Encoding /UniGB-UCS2-H /DescendantFonts [12 0 R] >>')
obj('<< /Type /Font /Subtype /CIDFontType0 /BaseFont /STSong-Light /CIDSystemInfo << /Registry (Adobe) /Ordering (GB1) /Supplement 4 >> /FontDescriptor 14 0 R /DW 1000 >>')
const chinese=['与本雅明、巴尔特、桑塔格一起','阅读文字，记录思考。','这是新的段落。']
const content=chinese.map((s,j)=>Array.from(s,(c,k)=>'BT /CN 20 Tf '+(35+k*21)+' '+[520,490,430][j]+' Td <'+c.charCodeAt(0).toString(16)+'> Tj ET\n').join('')).join('')
obj('<< /Length '+content.length+' >>\nstream\n'+content+'endstream')
obj('<< /Type /FontDescriptor /FontName /STSong-Light /Flags 6 /FontBBox [0 -200 1000 900] /ItalicAngle 0 /Ascent 880 /Descent -120 /CapHeight 700 /StemV 80 >>')
obj('<< /Type /Page /Parent 2 0 R /Resources << >> /MediaBox [0 0 480 620] >>')
const xref=pdf.length
pdf+='xref\n0 16\n0000000000 65535 f \n'+offsets.map(x=>String(x).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Root 1 0 R /Size 16 >>\nstartxref\n'+xref+'\n%%EOF'
fs.writeFileSync(dir+'/The Art of Reading.pdf',pdf)

