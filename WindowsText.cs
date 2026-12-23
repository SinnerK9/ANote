using System;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using Windows.Media.Ocr;
using Windows.Graphics.Imaging;
using Windows.Storage.Streams;
using Windows.Globalization;

static class WindowsText {
    public static async Task<string> Read(byte[] bytes) {
        var engine=OcrEngine.TryCreateFromLanguage(new Language("zh-Hans-CN"));
        if(engine==null)throw new Exception("没有安装 Windows 简体中文 OCR。");
        using(var stream=new InMemoryRandomAccessStream()){
            using(var writer=new DataWriter(stream)){
                writer.WriteBytes(bytes);
                await writer.StoreAsync();
                writer.DetachStream();
            }
            stream.Seek(0);
            var decoder=await BitmapDecoder.CreateAsync(stream);
            using(var image=await decoder.GetSoftwareBitmapAsync(BitmapPixelFormat.Bgra8,BitmapAlphaMode.Ignore)){
                var result=await engine.RecognizeAsync(image);
                // A Chinese recognizer can confuse Latin letters with digits.
                if(!System.Text.RegularExpressions.Regex.IsMatch(result.Text,@"[\u3400-\u9fff]") &&
                   System.Text.RegularExpressions.Regex.IsMatch(result.Text,@"[a-zA-Z]{3}")){
                    var english=OcrEngine.TryCreateFromLanguage(new Language("en-US"));
                    if(english!=null){
                        var alternative=await english.RecognizeAsync(image);
                        if(alternative.Text.Length>0)result=alternative;
                    }
                }
                var output=new StringBuilder();
                int line=0;
                foreach(var row in result.Lines){
                    line++;
                    foreach(var word in row.Words){
                        var r=word.BoundingRect;
                        output.AppendFormat("5\t1\t1\t1\t{0}\t1\t{1}\t{2}\t{3}\t{4}\t-1\t{5}\n",line,(int)r.X,(int)r.Y,(int)r.Width,(int)r.Height,word.Text);
                    }
                }
                return output.ToString();
            }
        }
    }
#if BENCH
    static void Main(string[] args){
        try{foreach(var f in args)File.WriteAllText(f+".tsv",Read(File.ReadAllBytes(f)).GetAwaiter().GetResult());}catch(Exception e){Console.WriteLine(e.GetType().Name); Console.WriteLine(e.Message);}
    }
#endif
}


