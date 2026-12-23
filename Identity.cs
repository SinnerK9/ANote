using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public class OriginInfo {
    public string id=Guid.NewGuid().ToString("N"),root,name,result="尚未扫描",last;
    public bool legacy,paused,removed;
}
public partial class Catalog {
    class Ledger {
        public int schema=1;
        public Prefs prefs;
        public List<ResourceFile> items;
    }
    readonly string ledger=Path.Combine(Library.Root,"catalog-v1.json");
    List<ResourceFile> rows=new List<ResourceFile>();
    static T Clone<T>(T item){
        var j=new JavaScriptSerializer{MaxJsonLength=int.MaxValue};
        return j.Deserialize<T>(j.Serialize(item));
    }
    static bool Same(string a,string b){return String.Equals(a,b,StringComparison.OrdinalIgnoreCase);}
    public Catalog(){
        if(File.Exists(ledger)){
            var data=Library.Json.Deserialize<Ledger>(File.ReadAllText(ledger));
            if(data.schema!=1||data.items==null||data.prefs==null)throw new IOException("资料索引版本不受支持");
            settings=data.prefs;rows=data.items;
        }else{
            settings=File.Exists(config)?Library.Json.Deserialize<Prefs>(File.ReadAllText(config)):new Prefs();
            foreach(var root in settings.roots)settings.origins.Add(new OriginInfo{root=root,name=new DirectoryInfo(root).Name,legacy=true});
        }
        files=ValidateIndex(settings,rows);
    }
    static Dictionary<string,ResourceFile> ValidateIndex(Prefs p,List<ResourceFile> items){
        var roots=p.origins.ToDictionary(s=>s.id);
        var result=new Dictionary<string,ResourceFile>();
        var paths=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach(var b in items){
            var r=roots[b.sourceId];
            if(!Same(b.root,r.root)||Path.IsPathRooted(b.relative)||b.relative.Split('\\').Any(k=>k==".."||k==".")||!paths.Add(b.path=Path.Combine(r.root,b.relative)))
                throw new IOException("资料位置冲突，未提交索引");
            result.Add(b.id,b);
        }
        return result;
    }
    void Commit(Prefs p,List<ResourceFile> items){
        var index=ValidateIndex(p,items);
        var data=Library.Json.Serialize(new Ledger{prefs=p,items=items});
        if(!File.Exists(ledger)||File.ReadAllText(ledger)!=data)
            Library.Atomic(ledger,s=>{var bytes=System.Text.Encoding.UTF8.GetBytes(data);s.Write(bytes,0,bytes.Length);},ledger+".bak");
        settings=p;rows=items;files=index;
    }
    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Sequential)]
    struct FileIdentity {
        public uint attributes,createdLow,createdHigh,accessLow,accessHigh,writeLow,writeHigh,volume,high,low,links,indexHigh,indexLow;
    }
    [System.Runtime.InteropServices.DllImport("kernel32.dll")]
    static extern bool GetFileInformationByHandle(Microsoft.Win32.SafeHandles.SafeFileHandle file,out FileIdentity info);
    static string FileKey(FileInfo f){
        FileIdentity info;
        using(var stream=File.Open(f.FullName,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
            if(!GetFileInformationByHandle(stream.SafeFileHandle,out info)||info.links!=1||(info.indexLow==0&&info.indexHigh==0))return null;
            return info.volume+"-"+info.indexHigh+"-"+info.indexLow;
        }
    }
    static string Digest(FileInfo f){
        using(var stream=new FileStream(f.FullName,FileMode.Open,FileAccess.Read,FileShare.Read,65536,FileOptions.SequentialScan))
        using(var h=SHA256.Create())return Convert.ToBase64String(h.ComputeHash(stream));
    }
    // Scan a private copy. Missing entries stay addressable by their original ID.
    List<ResourceFile> Discover(OriginInfo src,List<ResourceFile> old,string target,bool moving,ref int skipped){
        var prior=old.ToDictionary(b=>b.relative,StringComparer.OrdinalIgnoreCase);
        var found=new List<ResourceFile>();
        var dirs=new Stack<DirectoryInfo>();dirs.Push(new DirectoryInfo(src.root));
        var failed=false;var before=skipped;
        while(dirs.Count>0){
            var dir=dirs.Pop();
            try{
                if((dir.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException();
                foreach(var entry in dir.EnumerateFileSystemInfos()){
                    if((entry.Attributes&(FileAttributes.ReparsePoint|FileAttributes.Hidden|FileAttributes.System))!=0)continue;
                    if(entry is DirectoryInfo){
                        if(!Within(entry.FullName,Library.Root)&&!Within(entry.FullName,Program.Cache)&&
                           (target==""||!Within(entry.FullName,target)))dirs.Push((DirectoryInfo)entry);
                        continue;
                    }
                    var f=(FileInfo)entry;
                    var ext=f.Extension.TrimStart('.').ToLowerInvariant();
                    if(!formats.Contains(ext)||f.Name.StartsWith("~$"))continue;
                    var b=new ResourceFile{root=src.root,sourceId=src.id,name=f.Name,ext=ext,relative=f.FullName.Substring(src.root.Length).TrimStart('\\'),state="ok"};
                    ResourceFile prev;prior.TryGetValue(b.relative,out prev);
                    try{
                        b.size=f.Length;b.modified=f.LastWriteTimeUtc;b.born=f.CreationTimeUtc.Ticks;
                        b.fileKey=FileKey(f);
                        if(!moving&&prev!=null&&prev.fileKey==b.fileKey&&prev.digest!=null&&prev.stamp==b.stamp&&prev.size==b.size&&prev.born==b.born){
                            // Reuse a digest only for an unchanged file at this location.
                            b.digest=prev.digest;
                        }else{
                            b.digest=Digest(f);
                            f.Refresh();
                            if(!f.Exists||f.Length!=b.size||f.LastWriteTimeUtc!=b.modified){b.digest=null;b.state="denied";skipped++;}
                        }
                    }catch(UnauthorizedAccessException){b.state="denied";skipped++;}
                     catch(IOException){b.state="denied";skipped++;}
                    found.Add(b);
                }
            }catch(UnauthorizedAccessException){failed=true;skipped++;}
             catch(IOException){failed=true;skipped++;}
        }
        if(moving&&(skipped!=before||found.Count==0))throw new IOException("新目录为空或无法完整读取，保留原绑定。");
        var byPath=found.ToDictionary(x=>x.relative,StringComparer.OrdinalIgnoreCase);
        var added=found.Where(x=>!prior.ContainsKey(x.relative)&&x.digest!=null).ToLookup(x=>x.digest);
        var missing=old.Where(x=>!byPath.ContainsKey(x.relative)&&x.digest!=null).ToLookup(x=>x.digest);
        var result=new List<ResourceFile>();
        int matched=0;
        foreach(var a in old){
            ResourceFile b;
            if(!byPath.TryGetValue(a.relative,out b)){
                var choices=added[a.digest].ToList();
                if(!failed&&choices.Count==1&&missing[a.digest].Count()==1&&(moving||(a.fileKey!=null&&a.fileKey==choices[0].fileKey&&a.born==choices[0].born))&&a.size==choices[0].size)b=choices[0];
                else{
                    a.state=failed?(Directory.Exists(src.root)?"denied":"offline"):choices.Count>0?"conflict":"missing";
                    if(moving)throw new IOException("未匹配或存在冲突："+a.relative+"。请核对新目录，原绑定未变。");
                    result.Add(a);continue;
                }
            }
            if(moving&&(a.digest==null||a.digest!=b.digest||a.size!=b.size))throw new IOException("文件未验证或内容不同："+a.relative+"，迁移未提交。");
            b.id=a.id;
            if(b.digest==null){a.state="denied";result.Add(a);continue;}
            b.changed=a.changed||(a.digest!=null&&a.digest!=b.digest);
            result.Add(b);matched++;
        }
        foreach(var b in found.Where(x=>x.id==null)){
            b.id=src.legacy?Key(Path.Combine(src.root,b.relative)):Guid.NewGuid().ToString("N");
            result.Add(b);
        }
        src.last=DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss");
        src.result=String.Format("发现 {0} · 已核对 {1} · 异常 {2}",found.Count,matched,skipped-before);
        if(!failed)src.legacy=false;
        return result;
    }
    // Bind the WebView profile by local vault identity. A second location never
    // inherits the original backup destination or profile without confirmation.
    public bool ConfirmInitialIndex(Form owner){
        if(File.Exists(ledger)||!File.Exists(config))return true;
        if(MessageBox.Show(owner,"将为现有资料建立独立索引。原 sources.json 保留，不改写笔记和旧资料编号。首次扫描前会在库内 recovery 生成含历史与附件的未加密迁移包，之后读取文件核对指纹，可能较慢。请确认已备份知识库和学习记录。取消将退出。","启用新版资料索引",MessageBoxButtons.OKCancel,MessageBoxIcon.Information,MessageBoxDefaultButton.Button2)!=DialogResult.OK)return false;
        var backup=Path.Combine(Library.Root,"before-catalog-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(backup);
        foreach(var name in new[]{"notes.json","sources.json","research.json"}){
            var path=Path.Combine(Library.Root,name);
            if(File.Exists(path))File.Copy(path,Path.Combine(backup,name));
        }
        return true;
    }
    public string SelectProfile(Func<string,string,DialogResult> choose=null){
        var mapFile=Path.Combine(Program.Cache,"vault-profiles.json");
        using(var guard=File.Open(mapFile+".lock",FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None)){
            var profiles=File.Exists(mapFile)?Library.Json.Deserialize<Dictionary<string,string[]>>(File.ReadAllText(mapFile)):new Dictionary<string,string[]>();
            string id=settings.vaultId;
            string[] prior;
            bool known=profiles.TryGetValue(id,out prior);
            var legacy=Program.ExtraVault?"vault-"+Key(Program.Vault):"profile";
            var profile=known?prior[1]:legacy;
            if(!known&&profiles.Values.Any(v=>v[1]==profile))profile="vault-"+Guid.NewGuid().ToString("N");
            if(known&&!Same(prior[0],Library.Root)){
                var answer=choose!=null?choose(prior[0],Library.Root):MessageBox.Show("原位置："+prior[0]+"\n当前位置："+Library.Root+
                  "\n是：确认原库已移动，沿用本机学习记录和偏好。\n否：作为独立副本或备份恢复，使用新的本机配置，停用自动备份。\n取消：退出。","确认知识库身份",
                  MessageBoxButtons.YesNoCancel,MessageBoxIcon.Question,MessageBoxDefaultButton.Button3);
                if(answer==DialogResult.Cancel)return null;
                if(answer==DialogResult.Yes){
                    if(File.Exists(Path.Combine(prior[0],"catalog-v1.json")))throw new IOException("原知识库仍存在，请作为独立副本打开。");
                }else{
                    id=settings.vaultId=Guid.NewGuid().ToString("N");
                    profile="vault-"+id;
                    settings.enabled=false;settings.target="";settings.include=new string[0];
                    foreach(var s in settings.origins)s.paused=true;
                }
            }else if(!known&&File.Exists(ledger)){
                profile="vault-"+Guid.NewGuid().ToString("N");
                settings.enabled=false;settings.target="";settings.include=new string[0];
                foreach(var s in settings.origins)s.paused=true;
            }
            if(Path.GetFileName(profile)!=profile||profile==".."||profile==".")throw new IOException("本机配置无效");
            Commit(settings,rows);
            profiles[id]=new[]{Library.Root,profile};
            Write(mapFile,Library.Json.Serialize(profiles));
            return profile;
        }
    }
    bool scanning;
    public async Task<object> Scan(string only="",string moveTo="",Form owner=null){
        if(scanning)throw new IOException("正在扫描，请稍后重试");
        scanning=true;
        try{
            var initial=settings;var old=rows;
            int skipped=0;
            var options=Clone(initial);
            if(only!=""&&!options.origins.Any(s=>s.id==only&&!s.removed))throw new IOException("来源已移除");
            var moved=moveTo!="";
            var result=await Task.Run(()=>{
                var all=new List<ResourceFile>();
                var groups=Clone(old).ToLookup(r=>r.sourceId);
                foreach(var src in options.origins){
                    var group=groups[src.id].ToList();
                    if(src.removed||only!=""&&only!=src.id||only==""&&src.paused){
                        if(src.removed)foreach(var b in group)b.state="detached";
                        all.AddRange(group);continue;
                    }
                    if(moved){
                        string from=src.root;
                        if(group.Count==0||Within(moveTo,Library.Root)||Within(Library.Root,moveTo)||
                            options.origins.Any(s=>s!=src&&(Within(moveTo,s.root)||Within(s.root,moveTo)))||
                            (options.target!=""&&(Within(moveTo,options.target)||Within(options.target,moveTo))))throw new IOException("无旧索引或目标目录重叠。");
                        src.root=moveTo;
                        foreach(var sh in options.shelves.Where(s=>s.root==from))sh.root=moveTo;
                        foreach(var paths in new[]{options.roots,options.include,options.hiddenShelves})
                            for(int i=0;i<paths.Length;i++)if(paths[i]==from)paths[i]=moveTo;
                    }
                    all.AddRange(Discover(src,group,options.target,moved,ref skipped));
                }
                return all;
            });
            if(moved){
                var source=options.origins.Single(s=>s.id==only);
                var count=old.Count(b=>b.sourceId==only);
                var summary=initial.origins.Single(s=>s.id==only).root+"\n→ "+moveTo+"\n已验证 "+count+" 份原资料，新增 "+(result.Count-old.Count)+" 份。\n原资料 ID 和书架规则不变。确认切换？";
                if(owner!=null&&MessageBox.Show(owner,summary,"迁移预览",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)return null;
            }
            if(moved){
                await Task.Run(()=>{
                    foreach(var item in result.Where(x=>x.sourceId==only)){
                        var f=new FileInfo(Path.Combine(item.root,item.relative));
                        if(f.Length!=item.size||f.LastWriteTimeUtc.Ticks/10000!=item.stamp||f.CreationTimeUtc.Ticks!=item.born||FileKey(f)!=item.fileKey)
                            throw new IOException("预览后文件发生变化，已取消迁移。");
                    }
                });
            }
            if(old.Select(x=>x.id).Except(result.Select(x=>x.id)).Any())throw new IOException("资料索引不完整。");
            if(settings!=initial)throw new IOException("配置已变更，请重新扫描");
            if(options.legacyReferences!=null)
                options.unresolvedLegacy=options.legacyReferences.Except(result.Select(x=>x.id)).ToArray();
            Commit(options,result);
            return new {items=rows.Where(x=>x.state!="detached"),skipped,prefs=settings};
        }finally{scanning=false;}
    }
}

