using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public partial class Catalog {
    public string PrepareUpgrade(string seed,Data db){
        if(!settings.origins.Any(x=>x.legacy)||!String.IsNullOrEmpty(settings.rollback))return settings.rollback;
        var path=Portable(null,false,seed,db,true);
        var ids=new HashSet<string>();
        foreach(var id in db.books.Keys)ids.Add(id);
        foreach(var shelf in settings.shelves)foreach(var id in (shelf.exceptions??new string[0]).Concat(shelf.added??new string[0]))ids.Add(id);
        using(var zip=ZipFile.OpenRead(path)){
            foreach(var item in zip.Entries.Where(x=>x.FullName.EndsWith(".json")&&!x.FullName.StartsWith("catalog-")&&!x.FullName.StartsWith("manifest-"))){
                using(var reader=new StreamReader(item.Open())){
                    foreach(Match m in Regex.Matches(reader.ReadToEnd(),@"(?<![0-9a-fA-F])[A-F0-9]{32}(?![0-9a-fA-F])"))ids.Add(m.Value);
                }
            }
        }
        var p=Clone(settings);
        p.rollback=Path.GetFileName(path);
        p.legacyReferences=ids.ToArray();
        Commit(p,rows);
        return p.rollback;
    }
    public static string Seed {get{return Path.Combine(Library.Root,"restore-profile.json");}}
    static readonly Regex allowed=new Regex(@"^(notes\.json|catalog-v1\.json|restore-profile\.json|research-archive\.json|assets/[a-f0-9-]{36}\.[a-z0-9]{1,12}|\.history/[a-f0-9-]{36}/\d{18,19}-[a-f0-9]{32}\.json(\.keep)?)\z");
    static string HashStream(Stream input,Stream output,long limit=long.MaxValue){
        using(var h=SHA256.Create()){
            byte[] block=new byte[65536];int n;
            while((n=input.Read(block,0,block.Length))>0){
                if((limit-=n)<0)throw new IOException("迁移条目超过声明大小");
                h.TransformBlock(block,0,n,block,0);
                output.Write(block,0,n);
            }
            h.TransformFinalBlock(block,0,0);
            return Convert.ToBase64String(h.Hash);
        }
    }
    static void Put(ZipArchive zip,string name,Stream input,Dictionary<string,string> hashes){
        using(input)using(var stream=zip.CreateEntry(name).Open())hashes.Add(name,HashStream(input,stream));
    }
    static void CheckpointFile(string path,string name,ZipArchive zip,Dictionary<string,string> hashes){
        if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)throw new IOException("不能备份链接文件 "+name);
        Put(zip,name,File.OpenRead(path),hashes);
    }
    static void Tree(string dir,string prefix,ZipArchive zip,Dictionary<string,string> hashes){
        if(!Directory.Exists(dir))return;
        if((File.GetAttributes(dir)&FileAttributes.ReparsePoint)!=0)throw new IOException("不能备份链接目录");
        foreach(var path in Directory.EnumerateFiles(dir)){
            var name=prefix+Path.GetFileName(path);
            if(allowed.IsMatch(name))CheckpointFile(path,name,zip,hashes);
        }
        if(prefix==".history/")foreach(var child in Directory.EnumerateDirectories(dir))
            if(Regex.IsMatch(Path.GetFileName(child),@"^[a-f0-9-]{36}\z"))Tree(child,prefix+Path.GetFileName(child)+"/",zip,hashes);
    }
    public string Portable(Form owner,bool restore,string seed,Data db,bool rollback=false){
        string path,parent;
        if(rollback){
            parent=Path.Combine(Library.Root,"recovery");
            Directory.CreateDirectory(parent);
            path=Path.Combine(parent,"before-index-"+Guid.NewGuid().ToString("N")+".anotezip");
        }else{
#if TEST
        path=Path.GetFullPath("transfer.zip");parent=Path.GetFullPath("transfer");
#else
        if(restore){
            using(var file=new OpenFileDialog{Title="打开可信的 ANote 迁移包",Filter="迁移包|*.anotezip"}){
                if(file.ShowDialog(owner)!=DialogResult.OK)return null;path=file.FileName;
            }
            using(var folder=new FolderBrowserDialog{Description="选择新库的上级目录，不覆盖已有库"}){
                if(folder.ShowDialog(owner)!=DialogResult.OK)return null;parent=folder.SelectedPath;
            }
        }else{
            using(var file=new SaveFileDialog{FileName="ANote-"+DateTime.Now.ToString("yyyyMMdd-HHmmss")+".anotezip",Filter="迁移包|*.anotezip"}){
                if(file.ShowDialog(owner)!=DialogResult.OK)return null;path=file.FileName;parent=Path.GetDirectoryName(path);
            }
        }
#endif
        }
        string dest=Path.Combine(parent,"ANote-Library");
        var location=restore?dest:path;
        if(!rollback&&(Within(location,Library.Root)||Within(location,Program.Cache)||settings.origins.Any(s=>Within(location,s.root))||
            (settings.target!=""&&Within(location,settings.target))))throw new IOException("请选择知识库、来源和自动备份目录之外的位置。");
        if(restore)return RestorePackage(path,dest);
        if(scanning||db==null||File.Exists(Seed))throw new IOException("请等待初始化及扫描结束。");
        var j=Library.Json;
        var notes=j.Serialize(db);
        var index=j.Serialize(new Ledger{prefs=settings,items=rows});
        Library.Atomic(path,stream=>{
            using(var zip=new ZipArchive(stream,ZipArchiveMode.Create,true)){
                var hashes=new Dictionary<string,string>();
                Put(zip,"notes.json",new MemoryStream(Encoding.UTF8.GetBytes(notes)),hashes);
                Put(zip,"catalog-v1.json",new MemoryStream(Encoding.UTF8.GetBytes(index)),hashes);
                Put(zip,"restore-profile.json",new MemoryStream(Encoding.UTF8.GetBytes(seed)),hashes);
                var research=Path.Combine(Library.Root,"research.json");
                if(!File.Exists(research))research=Path.Combine(Library.Root,"research-archive.json");
                if(File.Exists(research))CheckpointFile(research,"research-archive.json",zip,hashes);
                Tree(Library.Assets,"assets/",zip,hashes);
                Tree(Path.Combine(Library.Root,".history"),".history/",zip,hashes);
                using(var w=new StreamWriter(zip.CreateEntry("manifest-v1.json").Open()))w.Write(j.Serialize(hashes));
            }
            stream.Flush();stream.Position=0;
            using(var archive=new ZipArchive(stream,ZipArchiveMode.Read,true)){
            if(archive.Entries.Sum(x=>x.Length)>(32L<<30)||archive.GetEntry("manifest-v1.json").Length>32000000)throw new IOException("迁移内容超过 32 GB 或清单超过 32 MB，未更新备份。");
            Dictionary<string,string> list;
            using(var read=new StreamReader(archive.GetEntry("manifest-v1.json").Open()))list=j.Deserialize<Dictionary<string,string>>(read.ReadToEnd());
            foreach(var pair in list)using(var entryStream=archive.GetEntry(pair.Key).Open())
                if(HashStream(entryStream,Stream.Null)!=pair.Value)throw new IOException("导出校验失败 "+pair.Key);
            }
        });
        return path;
    }
    public static string RestorePackage(string path,string dest){
        if(Directory.Exists(dest)||File.Exists(dest))throw new IOException("目标已存在，请选择其他目录。");
        string tmp=dest+".pending-"+Guid.NewGuid().ToString("N");
        Directory.CreateDirectory(tmp);
        try{
            return Unpack(path,tmp,dest);
        }catch(Exception ex){
            try{Directory.Delete(tmp,true);}
            catch(Exception cleanup){throw new IOException("恢复失败，未能清理临时目录 "+tmp+"："+cleanup.Message,ex);}
            throw;
        }
    }
    static string Unpack(string path,string tmp,string dest){
        using(var zip=ZipFile.OpenRead(path)){
            var manifest=zip.GetEntry("manifest-v1.json");
            if(manifest==null||manifest.Length>32000000)throw new IOException("迁移清单无效");
            Dictionary<string,string> expected;
            using(var r=new StreamReader(manifest.Open()))expected=Library.Json.Deserialize<Dictionary<string,string>>(r.ReadToEnd());
            long left=32L<<30;
            foreach(var item in zip.Entries){
                if(item==manifest)continue;
                var name=item.FullName;
                if(!allowed.IsMatch(name)||!expected.ContainsKey(name)||(left-=item.Length)<0)throw new IOException("迁移条目异常或超过 32 GB");
                var target=Path.Combine(tmp,name);
                Directory.CreateDirectory(Path.GetDirectoryName(target));
                using(var input=item.Open())using(var output=new FileStream(target,FileMode.CreateNew)){
                    if(HashStream(input,output,item.Length)!=expected[name]||output.Length!=item.Length)throw new IOException("迁移包校验失败 "+name);
                    output.Flush(true);
                }
                expected.Remove(name);
            }
            if(expected.Count!=0)throw new IOException("迁移包缺少条目");
        }
        var j=Library.Json;
        var data=j.Deserialize<Data>(File.ReadAllText(Path.Combine(tmp,"notes.json")));
        if(!File.Exists(Path.Combine(tmp,"restore-profile.json")))throw new IOException("缺少工作环境");
        Library.Validate(data);
        var file=Path.Combine(tmp,"catalog-v1.json");
        var ledgerData=j.Deserialize<Ledger>(File.ReadAllText(file));
        if(ledgerData.schema!=1)throw new IOException("未知索引版本");
        var p=ledgerData.prefs;
        var old=p.vaultId;
        p.rollback=null;
        p.vaultId=Guid.NewGuid().ToString("N");p.target="";p.enabled=false;p.include=new string[0];
        foreach(var s in p.origins)s.paused=true;
        foreach(var b in ledgerData.items)b.state="pending";
        var index=ValidateIndex(p,ledgerData.items);
        var profile=j.Deserialize<Dictionary<string,object>>(File.ReadAllText(Path.Combine(tmp,"restore-profile.json")));
        if((string)profile["vault"]!=old||!profile.ContainsKey("study")||!profile.ContainsKey("prefs"))throw new IOException("工作环境与知识库不匹配");
        Write(file,j.Serialize(ledgerData));
        var after=j.Deserialize<Ledger>(File.ReadAllText(file));
        if(!index.Keys.OrderBy(x=>x).SequenceEqual(ValidateIndex(after.prefs,after.items).Keys.OrderBy(x=>x)))throw new IOException("资料编号校验失败");
        Write(Path.Combine(tmp,"migration-report.json"),j.Serialize(new {original=old,restored=p.vaultId,notes=data.notes.Length,books=index.Count,shelves=p.shelves.Length,unresolved=data.books.Keys.Except(index.Keys).ToArray()}));
        Directory.Move(tmp,dest);
        return dest;
    }
}
