using System;
using System.IO;
using System.Linq;
using System.Text;
using System.Collections.Generic;
using System.Text.RegularExpressions;

static class History {
    static readonly Dictionary<string,DateTime> last=new Dictionary<string,DateTime>();
    static string Folder(string id){
        Guid key;
        if(!Guid.TryParseExact(id,"D",out key))throw new Exception("笔记编号无效");
        return Path.Combine(Library.Root,".history",key.ToString("D"));
    }
    static string Filename(string id,string key) {
        if(!Regex.IsMatch(key,@"^\d{18,19}-[a-f0-9]{32}\z"))throw new Exception("版本编号无效");
        return Path.Combine(Folder(id),key+".json");
    }
    public static void Save(Note note,bool pin){
        var folder=Folder(note.id);
        Directory.CreateDirectory(folder);
        var now=DateTime.UtcNow;
        var file=Filename(note.id,now.Ticks+"-"+Guid.NewGuid().ToString("N"));
        var bytes=Encoding.UTF8.GetBytes(Library.Json.Serialize(note));
        Library.Atomic(file,s=>s.Write(bytes,0,bytes.Length));
        if(pin)File.WriteAllText(file+".keep","");
        last[note.id]=now;
        foreach(var old in Directory.EnumerateFiles(folder,"*.json").Where(f=>!File.Exists(f+".keep")).OrderByDescending(f=>f).Skip(40)){
            if(Regex.IsMatch(Path.GetFileName(old),@"^\d{18,19}-[a-f0-9]{32}\.json\z"))File.Delete(old);
        }
    }
    public static void BeforeSave(Data current,Data next){
        var lookup=next.notes.ToDictionary(n=>n.id);
        foreach(var old in current.notes){
            Note n; DateTime time;
            if(!lookup.TryGetValue(old.id,out n)){Save(old,false);continue;}
            if(old.body==n.body&&old.title==n.title)continue;
            if(!last.TryGetValue(old.id,out time)||DateTime.UtcNow-time>=TimeSpan.FromMinutes(5))Save(old,false);
        }
    }
    public static object List(string id){
        var dir=Folder(id);
        if(!Directory.Exists(dir))return new object[0];
        return Directory.EnumerateFiles(dir,"*.json").OrderByDescending(f=>f).Select(f=>new {
            key=Path.GetFileNameWithoutExtension(f),date=File.GetLastWriteTime(f).ToString("yyyy-MM-dd HH:mm:ss"),pin=File.Exists(f+".keep")}).ToArray();
    }
    public static Note Read(string id,string key){
        return Library.Json.Deserialize<Note>(File.ReadAllText(Filename(id,key)));
    }
    public static void Pin(string id,string key,bool pin){
        var path=Filename(id,key);
        if(!File.Exists(path))throw new Exception("版本不存在");
        if(pin)File.WriteAllText(path+".keep","");else File.Delete(path+".keep");
    }
}
