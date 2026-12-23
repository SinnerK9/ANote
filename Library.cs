using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Linq;
using System.Windows.Forms;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;

public class Note {
    public object[] tableLayout;
    public Dictionary<string,string> anchors;
    public long deletedAt;
    public string kind,stage,dayKey;
    public string[] relatedNotes;
    public object[] links;
    public string id,title,body,folder;
    public string[] folders;
    public long time;
}
public class Reading {
    public string review,shelfStatus;
    public int stars;
    public string name;
    public string displayTitle,subtitle,author,spine,source,coverAsset;
    public string[] folders;
    public int page;
    public int total;
    public long lastRead;
    public object[] marks;
}
public class Data {
    public Note[] trash=new Note[0];
    public bool hasBooks;
    public Dictionary<string,Reading> books=new Dictionary<string,Reading>();
    public string[] folders;
    public Note[] notes;
    public long rev;
}
class Library {
    public static readonly JavaScriptSerializer Json=new JavaScriptSerializer { MaxJsonLength=int.MaxValue };
    public static readonly string Root=Program.Vault;
    public static readonly string Assets=Path.Combine(Root,"assets");
    static readonly string FileName=Path.Combine(Root,"notes.json");
    static readonly UTF8Encoding UTF8=new UTF8Encoding(false,true);
    static readonly Regex AssetName=new Regex(@"^assets/[a-f0-9-]{36}\.[a-z0-9]{1,12}\z");
    static readonly Regex Device=new Regex(@"^(con|prn|aux|nul|com\d|lpt\d)(\.|$)",RegexOptions.IgnoreCase);
    string previous;
    Data db;
    public Data Snapshot { get { return db; } }
    public static bool Image(string path){
        return AssetName.IsMatch(path)&&Regex.IsMatch(path,@"\.(png|jpg|jpeg|gif|webp|avif)\z");
    }
    public string Load(){
        // A downloaded backup can seed an empty library. Never replace an existing database.
        string index=Path.Combine(Root,"ANote-index.json");
        if(!File.Exists(FileName)&&File.Exists(index)){
            var snapshot=Json.Deserialize<Data>(File.ReadAllText(index,UTF8));
            if(snapshot.folders==null)snapshot.folders=new string[0];
            if(snapshot.hasBooks){
                snapshot.books=Json.Deserialize<Dictionary<string,Reading>>(File.ReadAllText(Path.Combine(Root,"Books.json"),UTF8));
                foreach(var b in snapshot.books.Values){
                    b.folders=b.folders??new string[0];
                    b.marks=b.marks??new object[0];
                }
            }
            foreach(var n in snapshot.notes){
                if(!Regex.IsMatch(n.id,@"^[a-f0-9-]{36}\z"))throw new Exception("备份索引中的笔记编号无效。");
                n.folders=n.folders??new string[0];
                string raw=File.ReadAllText(Path.Combine(Root,"Notes",n.id+".md"),UTF8).Replace("\r\n","\n");
                string heading="# "+n.title+"\n\n";
                n.body=(raw.StartsWith(heading,StringComparison.Ordinal)?raw.Substring(heading.Length):raw).Replace("](../assets/","](assets/");
            }
            Validate(snapshot);
            var bytes=UTF8.GetBytes(Json.Serialize(snapshot));
            using(var stream=new FileStream(FileName,FileMode.CreateNew,FileAccess.Write)){
                stream.Write(bytes,0,bytes.Length);
                stream.Flush(true);
            }
        }
        previous=File.Exists(FileName)?File.ReadAllText(FileName,UTF8):null;
        db=previous==null?new Data{ folders=new[]{"随笔","读书笔记","问题与思考"},notes=new Note[0]}:Json.Deserialize<Data>(previous);
        foreach(var n in db.notes){
            if(n.folders==null)n.folders=String.IsNullOrEmpty(n.folder)?new string[0]:new[]{n.folder};
            n.folder=null;
        }
        Validate(db);
        return Json.Serialize(db);
    }
    internal static void Validate(Data d){
        var names=new HashSet<string>(StringComparer.OrdinalIgnoreCase){"assets","ANote.json"};
        foreach(string f in d.folders){
            if(!names.Add(f)||f.Split('/').Any(p=>String.IsNullOrWhiteSpace(p)||p.IndexOfAny(Path.GetInvalidFileNameChars())>=0||p.EndsWith(".")||p.EndsWith(" ")||Device.IsMatch(p)))
                throw new Exception("分类名称重复或无效，请检查笔记库。");
        }
        var ids=new HashSet<string>();
        foreach(var n in d.notes){
            if(!ids.Add(n.id)||!Regex.IsMatch(n.id,@"^[a-f0-9-]{36}\z")||n.title==null||n.body==null||n.folders==null||n.folders.Any(f=>!d.folders.Contains(f)))
                throw new Exception("笔记格式或所属分类无效，未覆盖原文件。");
        }
    }
    public long Save(string text){
        var next=Json.Deserialize<Data>(text);
        Validate(next);
        if(next.rev!=db.rev||previous!=(File.Exists(FileName)?File.ReadAllText(FileName,UTF8):null))
            throw new Exception("磁盘上的笔记库已更改，请先保留当前草稿。");
        next.rev++;
        History.BeforeSave(db,next);
        string content=Json.Serialize(next);
        Atomic(FileName,stream=>{
            byte[] bytes=UTF8.GetBytes(content);
            stream.Write(bytes,0,bytes.Length);
        }, FileName+".bak");
        db=next;previous=content;
        return db.rev;
    }
    public static void Atomic(string target,Action<FileStream> write,string backup=null){
        string temp=target+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            using(var stream=new FileStream(temp,FileMode.CreateNew,FileAccess.ReadWrite)){
                write(stream);stream.Flush(true);
            }
            if(File.Exists(target))File.Replace(temp,target,backup);
            else File.Move(temp,target);
        }finally{if(File.Exists(temp))File.Delete(temp);}
    }
    public string Upload(string ext,string data){
        if(!Regex.IsMatch(ext,@"^[a-z0-9]{1,12}\z"))throw new Exception("无效的文件扩展名");
        var bytes=Convert.FromBase64String(data);
        if(bytes.Length>52428800)throw new Exception("附件超过 50 MB");
        string name=Guid.NewGuid()+"."+ext;
        File.WriteAllBytes(Path.Combine(Assets,name),bytes);
        return "assets/"+name;
    }
    static string Safe(string title){
        string value=String.Concat(title.Select(c=>Path.GetInvalidFileNameChars().Contains(c)?'_':c)).Trim();
        if(value.Length>60)value=value.Substring(0,Char.IsHighSurrogate(value[59])?59:60);
        return value==""?"未命名":Device.IsMatch(value)?"_"+value:value;
    }
    public void Download(Form window,string path,string name){
        if(!AssetName.IsMatch(path))throw new Exception("附件路径无效");
        using(var dialog=new SaveFileDialog{Title="另存附件",FileName=Safe(name),Filter="所有文件|*.*"}){
            if(dialog.ShowDialog(window)==DialogResult.OK)File.Copy(Path.Combine(Root,path),dialog.FileName,true);
        }
    }
    static void AddText(ZipArchive zip,string path,string content){
        using(var writer=new StreamWriter(zip.CreateEntry(path).Open(),UTF8))writer.Write(content);
    }
    public bool Export(Form window,string study){
        string destination;
#if TEST
        destination=Path.GetFullPath("backup.zip");
#else
        using(var dialog=new SaveFileDialog{Title="导出笔记库",FileName="ANote-"+DateTime.Now.ToString("yyyy-MM-dd-HHmm")+".zip",Filter="ZIP 压缩包|*.zip"}){
            if(dialog.ShowDialog(window)!=DialogResult.OK)return false;
            destination=dialog.FileName;
        }
#endif
        if(destination.StartsWith(Root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new Exception("请将备份保存在笔记库以外。");
        Atomic(destination,stream=>{
            using(var zip=new ZipArchive(stream,ZipArchiveMode.Create,true,UTF8)){
                AddText(zip,"ANote.json",Json.Serialize(new {db.rev,db.notes,db.folders,db.books,db.hasBooks}));
                if(!String.IsNullOrEmpty(study))AddText(zip,"Study.json",study);
                var paths=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach(string f in db.folders){zip.CreateEntry(f+"/");paths.Add(f);}
                string orphan="未分类";
                while(paths.Contains(orphan))orphan+="_";
                foreach(var n in db.notes){
                    foreach(string folder in n.folders.Length>0?n.folders:new[]{orphan}){
                        string prefix=folder+"/"+Safe(n.title)+" - "+n.id.Substring(0,8);
                        string path=prefix+".md";
                        for(int i=2;!paths.Add(path);i++)path=prefix+"-"+i+".md";
                        string relative=String.Concat(Enumerable.Repeat("../",folder.Split('/').Length));
                        AddText(zip,path,"# "+(n.title==""?"无标题":n.title)+"\n\n"+n.body.Replace("](assets/","]("+relative+"assets/"));
                    }
                }
                foreach(var file in Directory.EnumerateFiles(Assets)){
                    string key="assets/"+Path.GetFileName(file);
                    if(AssetName.IsMatch(key)&&(db.notes.Any(n=>n.body.Contains(key))||db.books.Values.Any(b=>b.coverAsset==key)))zip.CreateEntryFromFile(file,key,CompressionLevel.NoCompression);
                }
            }
        });
        return true;
    }
}
