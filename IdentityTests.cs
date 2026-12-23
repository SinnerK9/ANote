using System;
using System.IO;
using System.Linq;
using System.Diagnostics;
class Program {
 public static string Base=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"identity-"+Guid.NewGuid().ToString("N"));
 public static string Vault=Path.Combine(Base,"library"),Cache=Path.Combine(Base,"cache");
 public static bool ExtraVault=false;
 static void Check(bool c,string msg){if(!c)throw new Exception(msg);Console.WriteLine("PASS "+msg);}
 static void Main(){
  Directory.CreateDirectory(Vault);Directory.CreateDirectory(Cache);
  string dir=Path.Combine(Base,"books"),dest=Path.Combine(Base,"destination");
  Directory.CreateDirectory(dir);
  string a=Path.Combine(dir,"a.txt"),id=Catalog.Key(a);
  File.WriteAllText(a,"one");
  var p=new Prefs{roots=new[]{dir},shelves=new[]{new ShelfInfo{title="A",root=dir,relative="",exceptions=new[]{id}}}};
  File.WriteAllText(Path.Combine(Vault,"sources.json"),Library.Json.Serialize(p));
  var c=new Catalog();
  var data=new Data{folders=new string[0],notes=new Note[0]};
  data.books[id]=new Reading{page=19,stars=4,review="原始资料"};
  var seed=Library.Json.Serialize(new {vault=c.settings.vaultId,study=new {schema=1,days=new object(),projects=new object[0]},prefs=new object()});
  var file=c.PrepareUpgrade(seed,data);
  Check(new Catalog().PrepareUpgrade(seed,data)==file,"repeatable checkpoint");
  var path=Path.Combine(Vault,"recovery",file);
  var restored=Path.Combine(Base,"recovered");
  Catalog.RestorePackage(path,restored);
  Check(Library.Json.Deserialize<Data>(File.ReadAllText(Path.Combine(restored,"notes.json"))).books[id].page==19,"pre-upgrade restore");
  bool refused=false;
  try{Catalog.RestorePackage(path,restored);}catch(IOException){refused=true;}
  Check(refused,"no overwrite");
  var bad=Path.Combine(Base,"bad.zip");File.Copy(path,bad);
  using(var z=System.IO.Compression.ZipFile.Open(bad,System.IO.Compression.ZipArchiveMode.Update)){
   z.GetEntry("notes.json").Delete();
   using(var w=new StreamWriter(z.CreateEntry("notes.json").Open()))w.Write("{}");
  }
  refused=false;
  try{Catalog.RestorePackage(bad,restored+"-bad");}catch(IOException){refused=true;}
  Check(refused&&!Directory.Exists(restored+"-bad")&&!Directory.EnumerateDirectories(Base,"*.pending-*").Any(),"tamper rejection");
  c.Scan().Wait();var sid=c.settings.origins[0].id;
  Check(c.settings.legacyReferences.Contains(id)&&c.settings.unresolvedLegacy.Length==0,"legacy accounting");
  Check(c.files.ContainsKey(id),"legacy");
  var profile=c.SelectProfile();
  var registry=Path.Combine(Cache,"vault-profiles.json");
  var profiles=Library.Json.Deserialize<System.Collections.Generic.Dictionary<string,string[]>>(File.ReadAllText(registry));
  var vault=c.settings.vaultId;
  profiles[vault][0]=Path.Combine(Base,"former");
  File.WriteAllText(registry,Library.Json.Serialize(profiles));
  Check(c.SelectProfile((x,y)=>System.Windows.Forms.DialogResult.Yes)==profile,"moved vault profile");
  File.WriteAllText(registry,Library.Json.Serialize(profiles));
  Check(c.SelectProfile((x,y)=>System.Windows.Forms.DialogResult.No)!=profile&&c.settings.vaultId!=vault&&!c.settings.enabled,"copy isolation");
  c.Set(null,"pause",Library.Json.Serialize(new[]{sid}));
  c=new Catalog();c.Scan().Wait();
  Check(c.settings.shelves[0].exceptions.Single()==id,"restart exclusion");
  Directory.CreateDirectory(Path.Combine(dir,"sub"));
  string b=Path.Combine(dir,@"sub\b.txt");
  File.Move(a,b);c.Scan().Wait();
  Check(c.files[id].path==b&&c.files.Count==1,"move and rename");
  using(var held=File.Open(Path.Combine(Vault,"catalog-v1.json"),FileMode.Open,FileAccess.Read,FileShare.Read)){
   bool failed=false;
   try{c.Set(null,"shelves","[]");}catch(IOException){failed=true;}
   Check(failed&&c.settings.shelves.Length==1&&new Catalog().settings.shelves.Length==1,"commit blocked rollback");
  }
  Directory.Move(dir,dest);c.Scan().Wait();
  Check(c.files[id].state=="offline","offline");
  Directory.Move(dest,dir);c.Scan().Wait();
  Check(c.files[id].state=="ok","reconnect");
  using(var stream=File.Open(b,FileMode.Open,FileAccess.Read,FileShare.None)){
   c.Scan().Wait();Check(c.files[id].state=="denied","locked");
  }
  File.WriteAllText(b,"updated");c.Scan().Wait();
  Check(c.files[id].changed,"changed");
  File.Copy(b,a);c.Scan().Wait();
  Check(c.files.Count==2,"separate copies");
  Directory.CreateDirectory(dest);
  Directory.CreateDirectory(Path.Combine(dest,"sub"));
  File.Copy(b,Path.Combine(dest,@"sub\b.txt"));
  File.WriteAllText(Path.Combine(dest,"a.txt"),"wrong");
  try{c.Scan(sid,dest).Wait();}catch(AggregateException){}
  Check(new Catalog().files[id].root==dir,"mismatch rollback");
  File.Copy(a,Path.Combine(dest,"a.txt"),true);
  c.Scan(sid,dest).Wait();c=new Catalog();
  Check(c.files[id].root==dest&&c.settings.shelves[0].root==dest&&c.settings.shelves[0].exceptions.Single()==id,"source migration");
  c.Set(null,"shelves","[]");
  Check(c.settings.roots.Length==1&&c.files.Count==2,"delete shelf");
  for(int n=0;n<10000;n++){
   File.WriteAllText(Path.Combine(dest,n+".txt"),n.ToString());
   if(n!=999&&n!=9999)continue;
   var timer=Stopwatch.StartNew();c.Scan().Wait();var t=timer.ElapsedMilliseconds;
   c.Scan().Wait();Check(c.files.Count==n+3,"count "+c.files.Count+" scan "+t+"ms refresh "+(timer.ElapsedMilliseconds-t)+"ms");
  }
  var original=Path.Combine(dest,"a.txt");
  string originalId=c.files.Values.Single(x=>x.path==original).id;
  File.Move(original,Path.Combine(dest,"renamed.txt"));
  File.Copy(Path.Combine(dest,"renamed.txt"),Path.Combine(dest,"other.txt"));
  c.Scan().Wait();Check(c.files[originalId].state=="conflict","ambiguous");
  var candidate=c.files.Values.Single(x=>x.name=="renamed.txt");
  c.Set(null,"relink",Library.Json.Serialize(new[]{originalId,candidate.id,candidate.digest,candidate.relative}));
  c=new Catalog();Check(c.files[originalId].name=="renamed.txt","manual recovery");
  c.Set(null,"forget",dest);c.Scan().Wait();
  Check(new Catalog().files[id].state=="detached","detach");
 }
}
