using System;
using System.Collections.Generic;
using System.Linq;
using System.IO;
using System.Text;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Web.Script.Serialization;

public class ResourceFile {
    public string id,name,ext,relative,root,sourceId,state,digest,fileKey;
    public long born;
    public bool changed;
    public long size;
    [ScriptIgnore] public string path;
    public DateTime modified;
    public long stamp { get { return modified.Ticks/10000; } }
}
public class ShelfInfo {
    public string root,relative,title;
    public bool pinned,manual;
    public string[] exceptions,added;
    public string rule;
}
public class Prefs {
    public Dictionary<string,string> recovered=new Dictionary<string,string>();
    public string rollback;
    public string[] legacyReferences,unresolvedLegacy;
    public string vaultId=Guid.NewGuid().ToString("N");
    public List<OriginInfo> origins=new List<OriginInfo>();
    public string[] hiddenShelves=new string[0];
    public ShelfInfo[] shelves=new ShelfInfo[0];
    public string[] roots=new string[0], include=new string[0];
    public string target="";
    public bool enabled, classifications, reading, links,studyLog;
}
public partial class Catalog {
    static string config=Path.Combine(Library.Root,"sources.json");
    public Prefs settings;
    static string[] formats="pdf epub mobi azw azw3 fb2 md markdown txt html htm jpg jpeg png gif bmp webp avif doc docx ppt pptx".Split(' ');
    public Dictionary<string,ResourceFile> files=new Dictionary<string,ResourceFile>();
    static bool Within(string path,string parent){
        return (path.TrimEnd('\\')+"\\").StartsWith(parent.TrimEnd('\\')+"\\",StringComparison.OrdinalIgnoreCase);
    }
    public static string Key(string path){
        using(var h=SHA256.Create())return BitConverter.ToString(h.ComputeHash(Encoding.UTF8.GetBytes(path.ToUpperInvariant()))).Replace("-","").Substring(0,32);
    }
    static void Write(string path,string content){
        if(File.Exists(path)&&File.ReadAllText(path)==content)return;
        Library.Atomic(path,s=>{
            var bytes=Encoding.UTF8.GetBytes(content);
            s.Write(bytes,0,bytes.Length);
        });
    }
    public Prefs Set(Form owner,string command,string value){
        var next=Clone(settings);
        if(command=="source"||command=="target"){
            string path;
#if TEST
            path=Path.GetFullPath(command=="source"?"sources":"mirror");
            Directory.CreateDirectory(path);
#else
            using(var dialog=new FolderBrowserDialog{Description=command=="source"?"添加资料目录，包含所有子文件夹":"选择专用备份文件夹，ANote 会在里面创建 ANote-Backup 目录"}){
                if(dialog.ShowDialog(owner)!=DialogResult.OK)return settings;
                path=dialog.SelectedPath;
            }
#endif
            if(command=="source"){
                if(Within(path,Library.Root)||next.roots.Any(root=>Within(path,root)||Within(root,path))||
                  (next.target!=""&&(Within(path,next.target)||Within(next.target,path))))throw new Exception("目录与已有资料库或备份目录重叠。");
                var existing=next.origins.FirstOrDefault(x=>Same(x.root,path));
                if(existing!=null&&existing.removed&&!Same(existing.root,path))throw new IOException("来源位置不一致");
                if(existing==null)next.origins.Add(new OriginInfo{root=path,name=new DirectoryInfo(path).Name});
                else{
                    path=existing.root;existing.removed=false;
                }
                next.roots=next.roots.Concat(new[]{path}).ToArray();
            }else{
                path=Path.Combine(path,Program.ExtraVault?"ANote-Backup-"+Key(Library.Root).Substring(0,10):"ANote-Backup");
                if(Within(path,Library.Root)||Within(Library.Root,path)||next.roots.Any(root=>Within(path,root)||Within(root,path)))throw new Exception("请在笔记库和资料目录之外选择备份位置。");
                if(Directory.Exists(path)&&Directory.EnumerateFileSystemEntries(path).Any()&&!File.Exists(Path.Combine(path,"ANote-index.json")))throw new Exception("备份目录已有其他内容，请换一个空目录。");
                next.target=path;next.enabled=false;
            }
        }else if(command=="forget"){
            next.roots=next.roots.Where(r=>r!=value).ToArray();next.include=next.include.Where(r=>r!=value).ToArray();
            next.origins.Single(x=>x.root==value).removed=true;
        }else if(command=="pause"||command=="sourceName"){
            var args=Library.Json.Deserialize<string[]>(value);
            var source=next.origins.Single(x=>x.id==args[0]);
            if(command=="pause")source.paused=!source.paused;
            else if(!String.IsNullOrWhiteSpace(args[1]))source.name=args[1].Trim();
         }else if(command=="relink"){
            var pair=Library.Json.Deserialize<string[]>(value);
            if(!System.Text.RegularExpressions.Regex.IsMatch(pair[0],@"^[A-Fa-f0-9]{32}\z"))throw new IOException("旧资料编号无效");
            var records=Clone(rows);
            var previous=records.SingleOrDefault(r=>r.id==pair[0]);
            var candidate=records.Single(r=>r.id==pair[1]);
            if(previous!=null&&previous.state!="missing"&&previous.state!="conflict")throw new IOException("旧资料仍有绑定");
            if(candidate.state!="ok"||candidate.changed||candidate.digest!=pair[2]||candidate.relative!=pair[3]||next.recovered.ContainsKey(pair[1]))throw new IOException("候选资料已变化");
            if(previous!=null)records.Remove(previous);
            candidate.changed=previous==null||previous.digest!=candidate.digest||previous.changed;
            next.recovered[candidate.id]=pair[0];
            candidate.id=pair[0];
            Commit(next,records);return settings;
        }else if(command=="acceptChange"){
            var records=Clone(rows);
            records.Single(r=>r.id==value).changed=false;
            Commit(next,records);return settings;
        }else if(command=="shelves"){
            var shelves=Library.Json.Deserialize<ShelfInfo[]>(value);
            if(shelves.Any(s=>!next.roots.Contains(s.root)||s.relative==null||String.IsNullOrWhiteSpace(s.title)))throw new Exception("书架名称或目录无效。");
            next.hiddenShelves=next.roots.Where(r=>!shelves.Any(s=>s.root==r)).ToArray();
            next.shelves=shelves.Concat(next.shelves.Where(s=>!next.roots.Contains(s.root))).ToArray();
        }else if(command=="options"){
            var choice=Library.Json.Deserialize<Prefs>(value);
            if(choice.enabled&&next.target=="")throw new Exception("请先选择备份文件夹。");
            next.enabled=choice.enabled;next.reading=choice.reading;next.links=choice.links;
            next.studyLog=choice.studyLog;
            next.classifications=choice.classifications;next.include=choice.include.Intersect(next.roots).ToArray();
        }
        Commit(next,rows);
        return next;
    }
    static void Copy(string source,string target){
        var input=new FileInfo(source);var output=new FileInfo(target);
        if(!input.Exists)throw new IOException("找不到文件 "+source);
        if(output.Exists&&input.Length==output.Length&&input.LastWriteTimeUtc==output.LastWriteTimeUtc)return;
        Directory.CreateDirectory(Path.GetDirectoryName(target));
        Library.Atomic(target,s=>{using(var stream=File.OpenRead(source))stream.CopyTo(s);});
        File.SetLastWriteTimeUtc(target,input.LastWriteTimeUtc);
    }
    readonly System.Threading.SemaphoreSlim gate=new System.Threading.SemaphoreSlim(1);
    Dictionary<string,string> written=new Dictionary<string,string>();
    public async Task<string> Backup(Data db,bool full,string study){
        await gate.WaitAsync();
        try{
            var opt=settings;
            if(!opt.enabled)return "";
            var docs=files;
            return await Task.Run(()=>{
                string dest=opt.target;
                if(!Directory.Exists(Path.GetDirectoryName(dest)))throw new IOException("备份位置不可用，请检查磁盘。");
                Directory.CreateDirectory(dest);
                string notes=Path.Combine(dest,"Notes");
                Directory.CreateDirectory(notes);
                var json=new JavaScriptSerializer{MaxJsonLength=int.MaxValue};
                var index=new List<object>();
                foreach(var n in db.notes){
                    var file=Path.Combine(notes,n.id+".md");
                    var md="# "+n.title+"\n\n"+n.body.Replace("](assets/","](../assets/");
                    string prev;
                    if(full||!written.TryGetValue(file,out prev)||prev!=md){
                        Write(file,md);written[file]=md;
                    }
                    index.Add(new {n.id,n.title,n.time,n.kind,n.stage,n.dayKey,n.tableLayout,anchors=opt.links?n.anchors:null,relatedNotes=opt.links?n.relatedNotes:null,folders=opt.classifications?n.folders:null,links=opt.links?n.links:null});
                }
                foreach(var path in Directory.EnumerateFiles(Library.Assets))
                    Copy(path,Path.Combine(dest,"assets",Path.GetFileName(path)));
                if(opt.classifications||opt.links||opt.reading){
                    var info=new Dictionary<string,object>();
                    foreach(var pair in db.books){
                        var b=pair.Value;
                        info[pair.Key]=new {name=b.name,displayTitle=opt.classifications?b.displayTitle:null,subtitle=opt.classifications?b.subtitle:null,author=opt.classifications?b.author:null,spine=opt.classifications?b.spine:null,source=opt.classifications?b.source:null,coverAsset=opt.classifications?b.coverAsset:null,folders=opt.classifications?b.folders:null,page=opt.reading?b.page:0,total=opt.reading?b.total:0,lastRead=opt.reading?b.lastRead:0,marks=opt.reading?b.marks:null,review=opt.reading?b.review:null,stars=opt.reading?b.stars:0,shelfStatus=opt.reading?b.shelfStatus:null};
                    }
                    Write(Path.Combine(dest,"Books.json"),json.Serialize(info));
                }
                if(opt.studyLog&&!String.IsNullOrEmpty(study))Write(Path.Combine(dest,"Study.json"),study);
                Write(Path.Combine(dest,"ANote-index.json"),json.Serialize(new {notes=index,folders=opt.classifications?db.folders:null,hasBooks=opt.classifications||opt.links||opt.reading}));
                if(full){
                    foreach(var f in docs.Values.Where(d=>opt.include.Contains(d.root)&&d.state=="ok"&&!d.changed)){
                        if(settings!=opt)break;
                        Copy(f.path,Path.Combine(dest,"Sources",Key(f.root).Substring(0,8),f.relative));
                    }
                }
                return DateTime.Now.ToString("MM-dd HH:mm:ss");
            });
        }finally{gate.Release();}
    }
}
