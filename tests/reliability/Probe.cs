using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Security.AccessControl;
using System.Security.Principal;

class Program {
    static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Dest=Path.Combine(Root,"ANote-Library");
    public static readonly string Cache=Path.Combine(Root,"cache");
    public static readonly string Stop=Environment.GetCommandLineArgs()[1];
    public static readonly string Vault=Stop=="restart"?Dest:Path.Combine(Root,Stop=="legacy"?"legacy-library":"library");
    public static readonly bool ExtraVault=Stop=="restart";
    public static string Denied;
    static bool cancel;
    static Action duringPreview;
    static int previews;
    public static System.Windows.Forms.DialogResult Preview(string summary){
        previews++;
        if(duringPreview!=null)duringPreview();
        return cancel?System.Windows.Forms.DialogResult.No:System.Windows.Forms.DialogResult.Yes;
    }
    static Program(){}
    static void Check(bool pass,string name){
        if(!pass)throw new Exception(name);
        Console.WriteLine("PASS "+name);
    }
    static void ExpectRollback(Catalog c,string sid,string target,string name){
        var ledger=Path.Combine(Vault,"catalog-v1.json");
        var before=File.ReadAllText(ledger);
        var root=c.settings.origins.Single().root;
        bool refused=false;
        try{c.Scan(sid,target).GetAwaiter().GetResult();}catch(IOException){refused=true;}
        Check(refused&&File.ReadAllText(ledger)==before&&c.settings.origins.Single().root==root,name);
    }
    // Only deny enumeration on the newly created fixture directory, never its children.
    static void CheckDirectoryAccess(string sub,string id,string other){
        var dir=new DirectoryInfo(sub);
        var before=dir.GetAccessControl(AccessControlSections.Access);
        var restricted=dir.GetAccessControl(AccessControlSections.Access);
        using(var user=WindowsIdentity.GetCurrent()){
            restricted.AddAccessRule(new FileSystemAccessRule(user.User,FileSystemRights.ListDirectory,AccessControlType.Deny));
        }
        try{
            dir.SetAccessControl(restricted);
            bool denied=false;
            try{dir.GetFileSystemInfos();}catch(UnauthorizedAccessException){denied=true;}
            Check(denied,"Windows denied directory enumeration");
            new Catalog().Scan().Wait();
            var c=new Catalog();
            Check(c.files.Count==2&&c.files[id].state=="denied"&&c.files[other].state=="ok","real denial isolated on reload");
        }finally{
            restricted.SetSecurityDescriptorBinaryForm(before.GetSecurityDescriptorBinaryForm(),AccessControlSections.Access);
            dir.SetAccessControl(restricted);
        }
        var after=dir.GetAccessControl(AccessControlSections.Access);
        Func<DirectorySecurity,string[]> rules=acl=>acl.GetAccessRules(true,true,typeof(SecurityIdentifier))
            .Cast<FileSystemAccessRule>().Select(r=>String.Join("|",r.IdentityReference,r.AccessControlType,r.FileSystemRights,
                r.IsInherited,r.InheritanceFlags,r.PropagationFlags)).ToArray();
        Check(after.AreAccessRulesProtected==before.AreAccessRulesProtected&&rules(after).SequenceEqual(rules(before))
            &&dir.GetFiles().Length==1,"fixture permissions restored");
        new Catalog().Scan().Wait();
        Check(new Catalog().files[id].state=="ok","real denial reconnects with same ID");
    }
    static void Legacy(){
        Directory.CreateDirectory(Vault);
        string src=Directory.CreateDirectory(Path.Combine(Root,"legacy-books")).FullName;
        string[] names={"reading","excluded","added","link","project","plan","missing"};
        var ids=names.ToDictionary(x=>x,x=>Catalog.Key(Path.Combine(src,x+".txt")));
        foreach(var name in names.Take(6))File.WriteAllText(Path.Combine(src,name+".txt"),name);
        var shelf=new ShelfInfo{root=src,title="legacy",relative="",exceptions=new[]{ids["excluded"]},added=new[]{ids["added"]}};
        var j=Library.Json;
        File.WriteAllText(Path.Combine(Vault,"sources.json"),j.Serialize(new Prefs{roots=new[]{src},shelves=new[]{shelf}}));
        var c=new Catalog();
        var n=new Note{id=Guid.NewGuid().ToString(),folders=new string[0],title="legacy",body="example",
            links=new object[]{new {id=ids["link"],page=2}}};
        var db=new Data{folders=new string[0],notes=new[]{n}};
        db.books[ids["reading"]]=new Reading{page=3};
        db.books[ids["missing"]]=new Reading{page=7};
        var day=new {plans=new[]{new {book=ids["plan"]}}};
        var study=new {schema=1,days=new Dictionary<string,object>{{"2026-12-29",day}},projects=new[]{new {books=new[]{ids["project"]}}}};
        var seed=j.Serialize(new {vault=c.settings.vaultId,study,prefs=new object()});
        var package=c.PrepareUpgrade(seed,db);
        c.Scan().Wait();
        c=new Catalog();
        Check(ids.Values.All(c.settings.legacyReferences.Contains)&&c.settings.unresolvedLegacy.SequenceEqual(new[]{ids["missing"]})
            &&c.files.Count==6&&!c.files.ContainsKey(ids["missing"]),"legacy reading, shelf, note, project and plan IDs; missing remains unresolved");
        var restored=Path.Combine(Root,"legacy-rollback");
        Catalog.RestorePackage(Path.Combine(Vault,"recovery",package),restored);
        var old=j.Deserialize<Data>(File.ReadAllText(Path.Combine(restored,"notes.json")));
        Check(old.books[ids["missing"]].page==7&&old.books[ids["reading"]].page==3&&
            (string)((Dictionary<string,object>)old.notes.Single().links.Single())["id"]==ids["link"]&&
            File.ReadAllText(Path.Combine(restored,"restore-profile.json"))==seed,"pre-index rollback retains missing and linked records");
    }
    static void Source(){
        var src=Path.Combine(Root,"books");
        var sub=Path.Combine(src,"sub");
        Directory.CreateDirectory(sub);
        var a=Path.Combine(src,"a.txt");
        var b=Path.Combine(sub,"b.pdf");
        File.WriteAllText(a,"alpha");
        var sample=Path.Combine(Root,"fixture.pdf");
        File.Copy(sample,b);
        var id=Catalog.Key(b);
        var shelf=new ShelfInfo{title="auto",root=src,relative="",exceptions=new[]{id}};
        var manual=new ShelfInfo{title="manual",root=src,manual=true,relative="sub\\",exceptions=new[]{id}};
        var p=new Prefs{roots=new[]{src},shelves=new[]{shelf,manual},hiddenShelves=new[]{src}};
        var j=Library.Json;
        File.WriteAllText(Path.Combine(Vault,"sources.json"),j.Serialize(p));
        var c=new Catalog();
        c.Scan().Wait();
        var sid=c.settings.origins.Single().id;
        var other=Catalog.Key(a);
        Denied=sub;
        c.Scan().Wait();
        c=new Catalog();
        Check(c.files[id].state=="denied"&&c.files[other].state=="ok"&&c.files.Count==2,"partial denial retained on restart");
        Denied=null;
        c.Scan().Wait();
        Check(c.files[id].state=="ok","subtree reconnect");
        CheckDirectoryAccess(sub,id,other);
        c=new Catalog();
        var replacement=Path.Combine(Root,"replacement.txt");
        File.WriteAllText(replacement,"gamma");
        File.SetLastWriteTimeUtc(replacement,File.GetLastWriteTimeUtc(a));
        File.Replace(replacement,a,Path.Combine(Root,"old.txt"));
        c.Scan().Wait();
        c=new Catalog();
        Check(c.files[other].changed&&c.files[other].path==a,"same name, size and timestamp replacement flagged");
        var target=Path.Combine(Path.GetTempPath(),"anote-synthetic-"+Guid.NewGuid().ToString("N"));
        Console.WriteLine("Target "+target);
        var nested=Path.Combine(target,"sub");
        Directory.CreateDirectory(nested);
        var next=Path.Combine(nested,"b.pdf");
        File.Copy(a,Path.Combine(target,"a.txt"));
        File.WriteAllText(next,"wrong");
        ExpectRollback(c,sid,target,"mismatched destination rollback");
        File.Copy(sample,next,true);
        Denied=nested;
        ExpectRollback(c,sid,target,"unreadable destination rollback");
        Denied=null;
        var ledger=Path.Combine(Vault,"catalog-v1.json");
        var baseline=File.ReadAllBytes(ledger);
        cancel=true;
        var result=c.Scan(sid,target).GetAwaiter().GetResult();
        Check(result==null&&previews==1&&c.files[id].path==b&&baseline.SequenceEqual(File.ReadAllBytes(ledger)),"declined preview leaves original binding");
        c=new Catalog();
        Check(c.settings.origins.Single().root==src&&c.settings.shelves.All(s=>s.root==src)&&c.files[id].path==b,"cancel survives catalog reload");
        cancel=false;
        duringPreview=()=>File.AppendAllText(next,"changed after preview");
        ExpectRollback(c,sid,target,"destination modified after preview");
        duringPreview=null;
        File.Copy(sample,next,true);
        c.Scan(sid,target).Wait();
        c=new Catalog();
        Check(c.files[id].path==next&&c.files[other].changed&&c.settings.hiddenShelves.Single()==target&&
            c.settings.shelves.Length==2&&c.settings.shelves.All(s=>s.root==target&&s.exceptions.Single()==id),"migration retains IDs, change flag and shelf rules");
        Console.WriteLine(Path.GetPathRoot(target)==Path.GetPathRoot(src)?"Same drive only":"Different drives");
        c.Scan(sid,src).Wait();
        c=new Catalog();
        Check(previews==4&&c.files[id].path==b&&File.ReadAllBytes(sample).SequenceEqual(File.ReadAllBytes(b)),"return to source");
        var note=new Note{id=Guid.NewGuid().ToString(),title="test",body="> ANote-2 ANote-3\n>\n> — 《b.pdf》 · 第 2–3 页",folders=new string[0],
            links=new object[]{new {id,name="b.pdf",page=2,endPage=3,quote="ANote-2 ANote-3"}}};
        var db=new Data{folders=new string[0],notes=new[]{note}};
        db.books[id]=new Reading{page=3,total=4,marks=new object[]{2,3},review="review"};
        File.WriteAllText(Path.Combine(Vault,"notes.json"),j.Serialize(db));
        var day=new {plans=new[]{new {project="project",book=id,note=note.id}},books=new[]{id},notes=new[]{note.id}};
        var seed=j.Serialize(new {vault=c.settings.vaultId,study=new {schema=1,days=new Dictionary<string,object>{{"2026-12-29",day}},projects=new[]{new {id="project",books=new[]{id},notes=new[]{note.id}}}},prefs=new Dictionary<string,string>{{"anote.look","{}"},{"anote.dashboard","{}"}}});
        var package=c.Portable(null,false,seed,db,true);
        File.WriteAllLines(Path.Combine(Root,"run.txt"),new[]{package,id,c.settings.vaultId,note.id});
        foreach(var f in new[]{"catalog-v1.json","notes.json"})File.Copy(Path.Combine(Vault,f),Path.Combine(Root,f+".baseline"));
    }
    static void Run(){
        if(Stop=="legacy"){Legacy();return;}
        if(Stop=="source"){
            Directory.CreateDirectory(Vault);Directory.CreateDirectory(Cache);
            Source();return;
        }
        var info=File.ReadAllLines(Path.Combine(Root,"run.txt"));
        var id=info[1];
        if(Stop=="corrupt"){
            var copy=Path.Combine(Root,"incomplete.zip");
            File.Copy(info[0],copy);
            using(var z=System.IO.Compression.ZipFile.Open(copy,System.IO.Compression.ZipArchiveMode.Update))
                z.GetEntry("restore-profile.json").Delete();
            bool refused=false;
            try{Catalog.RestorePackage(copy,Dest);}catch(IOException){refused=true;}
            Check(refused&&!Directory.Exists(Dest)&&!Directory.EnumerateDirectories(Root,"*.pending-*").Any(),
                "incomplete package rejected before publication");
            return;
        }
        if(Stop=="io"){
            bool refused=false;
            try{Catalog.RestorePackage(info[0],Dest);}catch(IOException ex){refused=ex.Message=="synthetic write failure";}
            Check(refused&&!Directory.Exists(Dest)&&Directory.GetDirectories(Root,"*.pending-*").Length==0,"handled IO failure cleaned staging");
            return;
        }
        if(Stop=="entry"||Stop=="publish"||Stop=="retry"){
            if(Stop!="entry"){
                var dirs=Directory.GetDirectories(Root,"ANote-Library.pending-*");
                Check(!Directory.Exists(Dest)&&dirs.Length==(Stop=="publish"?1:2)&&dirs.All(d=>File.Exists(Path.Combine(d,"notes.json"))),"interruption leaves only pending directories");
                Check(dirs.Any(d=>File.Exists(Path.Combine(d,"migration-report.json")))==(Stop=="retry"),"interruption stage");
            }
            Catalog.RestorePackage(info[0],Dest);
            return;
        }
        var c=new Catalog();
        var lib=new Library();lib.Load();
        var n=lib.Snapshot.notes.Single();
        var link=(Dictionary<string,object>)n.links.Single();
        var r=lib.Snapshot.books[id];
        Check(n.id==info[3]&&(string)link["id"]==id&&(int)link["page"]==2&&(int)link["endPage"]==3&&
            (string)link["quote"]=="ANote-2 ANote-3"&&r.page==3&&r.marks.Cast<int>().SequenceEqual(new[]{2,3})&&r.review=="review",Stop+" references");
        if(Stop=="original"){
            Check(c.settings.vaultId==info[2]&&new[]{"catalog-v1.json","notes.json"}.All(f=>
                File.ReadAllBytes(Path.Combine(Vault,f)).SequenceEqual(File.ReadAllBytes(Path.Combine(Root,f+".baseline")))),"original unchanged");
            return;
        }
        Check(c.settings.vaultId!=info[2]&&!c.settings.enabled&&c.settings.origins.Single().paused&&c.files[id].state=="pending"&&
            c.settings.shelves.All(s=>s.exceptions.Single()==id)&&File.ReadAllText(Catalog.Seed).Contains(id),"independent identity, paused source and retained project");
        File.Copy(Path.Combine(Vault,"catalog-v1.json"),Path.Combine(Root,"pending.json"));
        c.Scan(c.settings.origins.Single().id).Wait();
        Check(new Catalog().files[id].state=="ok","restored explicit refresh");
    }
    static int Main(){
        try{Run();return 0;}catch(Exception e){Console.Error.WriteLine(e);return 1;}
    }
}
