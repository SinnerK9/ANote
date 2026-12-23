using System;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program {
    public static readonly string Vault=VaultPath();
    public static readonly bool ExtraVault=Path.GetFileName(Vault)=="ANote-Library";
    static string VaultPath(){
        var path=Environment.GetEnvironmentVariable("ANOTE_EXTRA_VAULT");
        if(!String.IsNullOrEmpty(path)&&Path.IsPathRooted(path)&&Path.GetFileName(path)=="ANote-Library")return Path.GetFullPath(path);
        return Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"library");
    }
    public static readonly string Cache = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ANote","desktop");
    public static readonly string Runtime = Path.Combine(Cache,"1.0.3405.78");
    public static ZipArchive Resources;

    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        try {
            Resources = new ZipArchive(Assembly.GetExecutingAssembly().GetManifestResourceStream("bundle"));
            Directory.CreateDirectory(Runtime);
            foreach (var entry in Resources.Entries) {
                if (!entry.FullName.EndsWith(".dll")) continue;
                string path = Path.Combine(Runtime, entry.Name);
                if (File.Exists(path) && new FileInfo(path).Length == entry.Length) continue;
                entry.ExtractToFile(path, true);
            }
            AppDomain.CurrentDomain.AssemblyResolve += (s,e) => {
                string name = new AssemblyName(e.Name).Name;
                if (name != "Microsoft.Web.WebView2.Core" && name != "Microsoft.Web.WebView2.WinForms") return null;
                return Assembly.LoadFrom(Path.Combine(Runtime,name+".dll"));
            };
            Run();
        } catch(Exception ex) { Fail(ex); }
    }
    [System.Runtime.CompilerServices.MethodImpl(System.Runtime.CompilerServices.MethodImplOptions.NoInlining)]
    static void Run() {
        Directory.CreateDirectory(Library.Root);
        Directory.CreateDirectory(Library.Assets);
        FileStream gate;
        try { gate = File.Open(Path.Combine(Library.Root,".lock"),FileMode.OpenOrCreate,FileAccess.ReadWrite,FileShare.None); }
        catch(IOException) { throw new IOException("无法打开笔记库。请检查是否已打开 ANote，或文件夹是否可写。"); }
        using(gate) Application.Run(new MainWindow());
    }
    public static void Fail(Exception ex) {
#if TEST
        File.WriteAllText("result.txt",ex.ToString());
        Environment.Exit(1);
#else
        MessageBox.Show(ex.Message,"ANote",MessageBoxButtons.OK,MessageBoxIcon.Error);
#endif
    }
}

class MainWindow : Form {
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hwnd,int id,uint modifiers,uint key);
    [DllImport("user32.dll")] static extern bool UnregisterHotKey(IntPtr hwnd,int id);
    int hotkey;
    NotifyIcon tray;
    DesktopClock desktopClock;
#if TEST
    readonly bool normalTaskbar;
#endif
    ToolStripMenuItem captureItem;
    FormWindowState previousState=FormWindowState.Normal;
    void BringBack(bool capture){
        if(IsDisposed||!loaded||!Enabled)return;
        if(!Visible)Show();
        if(WindowState==FormWindowState.Minimized)WindowState=previousState;
        Activate();view.Focus();
        if(capture)view.CoreWebView2.PostWebMessageAsJson("{\"action\":\"captureIdea\"}");
    }
    void InitTray(){
        if(tray!=null)return;
        var menu=new ContextMenuStrip();
        menu.Items.Add("显示 ANote",null,(s,e)=>BringBack(false));
        captureItem=new ToolStripMenuItem("快速记录",null,(s,e)=>BringBack(true));
        menu.Items.Add(captureItem);
        var clockOption=new ToolStripMenuItem("后台显示番茄钟"){Enabled=false,Checked=true};
        desktopClock=new DesktopClock(this,clockOption,()=>BringBack(false));
        desktopClock.Toggle+=phase=>{
            if(loaded&&!canClose)view.CoreWebView2.PostWebMessageAsJson(Library.Json.Serialize(new {action="clockToggle",phase}));
        };
        menu.Items.Add(clockOption);
        menu.Items.Add("速记快捷键…",null,(s,e)=>{
            BringBack(false);
            if(loaded&&Enabled)view.CoreWebView2.PostWebMessageAsJson("{\"action\":\"captureSettings\"}");
        });
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("退出 ANote",null,(s,e)=>{if(Enabled){BringBack(false);Close();}});
        tray=new NotifyIcon{Icon=Icon,ContextMenuStrip=menu,Text="ANote"};
        tray.DoubleClick+=(s,e)=>BringBack(false);
#if !TEST
        tray.Visible=true;
#endif
        UpdateTrayKey();
    }
    void UpdateTrayKey(){
        if(captureItem==null)return;
        captureItem.ShortcutKeyDisplayString=hotkey==0?"":"Ctrl+Alt+"+(hotkey==32?"空格":((char)hotkey).ToString());
    }
    void SetCaptureKey(int key) {
        if(key==hotkey)return;
        if(key!=0&&key!=32&&key!=73&&key!=74)throw new Exception("无效快捷键");
#if !TEST
        if(key!=0&&!RegisterHotKey(Handle,key,0x4003,(uint)key))throw new Exception("快捷键已被占用，请换一个组合。");
        if(hotkey!=0)UnregisterHotKey(Handle,hotkey);
#endif
        hotkey=key;UpdateTrayKey();
    }
    [DllImport("user32.dll")] static extern int GetDpiForWindow(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr hwnd, IntPtr after, int x,int y,int w,int h,uint flags);
#if TEST
    [DllImport("user32.dll")] static extern IntPtr GetWindowDpiAwarenessContext(IntPtr hwnd);
    [DllImport("user32.dll")] static extern int GetAwarenessFromDpiAwarenessContext(IntPtr context);
#endif
    const string Origin = "https://anote.invalid/";
    readonly WebView2 view = new WebView2();
    readonly Library library = new Library();
    readonly Catalog catalog = new Catalog();
    bool loaded, canClose, integrated, maximized;
    Size normalSize;
    void UpdateFrame() {
        if(!integrated || WindowState==FormWindowState.Minimized)return;
        bool zoomed=IsZoomed(Handle);
        // Leave a native resize edge outside the child WebView.
        Padding=new Padding(zoomed?0:Math.Max(3,GetDpiForWindow(Handle)/24));
        if(zoomed==maximized)return;
        // WinForms may add the standard frame back to the restored size.
        // Only correct that exact change, preserving snap and drag.
        if(zoomed)normalSize=RestoreBounds.Size;
        else {
            var before=normalSize;
            BeginInvoke(new Action(()=>{
                if(!maximized && !before.IsEmpty && Size==base.SizeFromClientSize(before)) Size=before;
            }));
        }
        maximized=zoomed;
        if(loaded)view.CoreWebView2.PostWebMessageAsJson(Library.Json.Serialize(new {action="frame",maximized}));
    }
    public MainWindow() {
        Text="ANote"; Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.Manual;
        AutoScaleMode=AutoScaleMode.None;
        Location=Screen.FromPoint(Cursor.Position).WorkingArea.Location;
        BackColor=Color.White;
        Opacity=0;
        view.Dock=DockStyle.Fill; Controls.Add(view);
        Shown += Init;
        FormClosed += (s,e)=>{if(hotkey!=0)UnregisterHotKey(Handle,hotkey);if(desktopClock!=null)desktopClock.Dispose();if(tray!=null){tray.Visible=false;tray.ContextMenuStrip.Dispose();tray.Dispose();}};
        Resize += (s,e)=>{
            UpdateFrame();
            if(WindowState!=FormWindowState.Minimized)previousState=WindowState;

        };
        FormClosing += (s,e) => {
            if (!loaded || canClose) return;
            e.Cancel=true;
            view.CoreWebView2.PostWebMessageAsJson("{\"action\":\"closing\"}");
        };
#if TEST
        normalTaskbar=ShowInTaskbar;
        Opacity=0; ShowInTaskbar=false;
#endif
    }
    // Only the native window uses device pixels. WebView2 scales CSS itself.
    static Size ScaledSize(int width,int height,int dpi,Rectangle area) {
        return new Size(Math.Min(area.Width,(width*dpi+48)/96),Math.Min(area.Height,(height*dpi+48)/96));
    }
    protected override void OnLoad(EventArgs e) {
        var area=Screen.FromHandle(Handle).WorkingArea;
        int dpi=GetDpiForWindow(Handle);
        MinimumSize=ScaledSize(900,580,dpi,area);
        var size=ScaledSize(1240,800,dpi,area);
        Bounds=new Rectangle(area.X+(area.Width-size.Width)/2,area.Y+(area.Height-size.Height)/2,size.Width,size.Height);
        base.OnLoad(e);
    }
    [StructLayout(LayoutKind.Sequential)]
    struct NativeRect { public int Left,Top,Right,Bottom; }
    protected override void WndProc(ref Message m) {
        if(m.Msg==0x0312&&hotkey!=0&&m.WParam.ToInt32()==hotkey&&loaded){
            BringBack(true);
            return;
        }
        const int WM_NCCALCSIZE=0x83,WM_NCHITTEST=0x84;
        if(integrated && m.Msg==WM_NCCALCSIZE){
            // Retain native system commands and snap. Windows extends a maximized
            // window past the work area by the thickness of the sizing frame.
            if(IsZoomed(Handle)){
                var outer=(NativeRect)Marshal.PtrToStructure(m.LParam,typeof(NativeRect));
                base.WndProc(ref m);
                var inner=(NativeRect)Marshal.PtrToStructure(m.LParam,typeof(NativeRect));
                inner.Top=outer.Top+(outer.Bottom-inner.Bottom);
                Marshal.StructureToPtr(inner,m.LParam,false);
            }
            m.Result=IntPtr.Zero;return;
        }
        if(integrated && m.Msg==WM_NCHITTEST && Padding.Left>0){
            int xy=unchecked((int)m.LParam.ToInt64());
            var p=PointToClient(new Point((short)xy,(short)(xy>>16)));
            int edge=Padding.Left, corner=edge*3;
            int x=p.X,y=p.Y,w=ClientSize.Width,h=ClientSize.Height;
            if(x<edge || y<edge || x>=w-edge || y>=h-edge){
                int hit=y<corner?(x<corner?13:x>=w-corner?14:12):
                        y>=h-corner?(x<corner?16:x>=w-corner?17:15):x<edge?10:11;
                m.Result=(IntPtr)hit;return;
            }
        }
        const int WM_DPICHANGED=0x02e0;
        if(m.Msg==WM_DPICHANGED) {
            var r=(NativeRect)Marshal.PtrToStructure(m.LParam,typeof(NativeRect));
            var suggested=Rectangle.FromLTRB(r.Left,r.Top,r.Right,r.Bottom);
            var area=Screen.FromRectangle(suggested).WorkingArea;
            MinimumSize=ScaledSize(900,580,(int)(m.WParam.ToInt64()&0xffff),area);
            Bounds=suggested;
            UpdateFrame();
            m.Result=IntPtr.Zero;
            return;
        }
        base.WndProc(ref m);
    }
    async void Init(object sender, EventArgs args) {
        try {
            CoreWebView2Environment.SetLoaderDllFolderPath(Program.Runtime);
#if TEST
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"test-profile"));
#else
            if(!catalog.ConfirmInitialIndex(this)){canClose=true;Close();return;}
            string profile=catalog.SelectProfile();
            if(profile==null){canClose=true;Close();return;}
            var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Program.Cache,profile));
#endif
            await view.EnsureCoreWebView2Async(env);
            var core=view.CoreWebView2;
            try {
                core.Settings.IsNonClientRegionSupportEnabled=true;
                integrated=true;
                normalSize=Size;
                SetWindowPos(Handle,IntPtr.Zero,0,0,0,0,0x37); // SWP_FRAMECHANGED, preserve bounds and focus
                UpdateFrame();
            } catch(NotImplementedException) { integrated=false; }
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.IsBuiltInErrorPageEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.NewWindowRequested+=(s,e)=>e.Handled=true;
            core.NavigationStarting+=(s,e)=>e.Cancel=e.Uri!=Origin;
            core.ProcessFailed+=(s,e)=>{if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited){loaded=false;Program.Fail(new Exception("编辑窗口已关闭，请重新启动 ANote。"));Close();}};
            core.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            core.WebResourceRequested+=Resource;
            core.WebMessageReceived+=Message;
            core.Navigate(Origin);
#if !TEST
            RevealFallback();
#endif
#if TEST
            core.NavigationCompleted+=async(s,e)=> {
                if(await core.ExecuteScriptAsync("!!document.getElementById(\u0027restoreState\u0027)")=="true")return;
                var code=Encoding.UTF8.GetString(Read(Program.Resources.GetEntry("test.js"))).TrimStart('\ufeff');
                await core.ExecuteScriptAsync(code);
            };
#endif
        } catch(Exception ex) { Program.Fail(ex); Close(); }
    }
#if !TEST
    async void RevealFallback(){
        await Task.Delay(6000);
        if(!IsDisposed && Opacity==0)Opacity=1;
    }
#endif
    static byte[] Read(ZipArchiveEntry entry) {
        using(var stream=entry.Open()) using(var buffer=new MemoryStream()) {
            stream.CopyTo(buffer);return buffer.ToArray();
        }
    }
    void Resource(object s, CoreWebView2WebResourceRequestedEventArgs e) {
        var env=view.CoreWebView2.Environment;
        e.Response=env.CreateWebResourceResponse(null,404,"Not Found","");
        if(!e.Request.Uri.StartsWith(Origin,StringComparison.Ordinal))return;
        string path=new Uri(e.Request.Uri).AbsolutePath.TrimStart('/');
        if(path.StartsWith("resource/")){
            ResourceFile book;
            if(!catalog.files.TryGetValue(path.Substring(9),out book)||book.state!="ok"||book.changed||Array.IndexOf(catalog.settings.roots,book.root)<0)return;
            try{
                var currentFile=new FileInfo(book.path);
                if(!currentFile.Exists||currentFile.Length!=book.size||currentFile.LastWriteTimeUtc.Ticks/10000!=book.stamp)return;
                var stream=new FileStream(book.path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
                e.Response=env.CreateWebResourceResponse(stream,200,"OK","Content-Type: application/octet-stream\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
            }catch(IOException){}catch(UnauthorizedAccessException){}
            return;
        }
        if(path=="")path=File.Exists(Catalog.Seed)?"restore.html":"index.html";
        string type;
        switch(Path.GetExtension(path)){
            case ".html": type="text/html; charset=utf-8";break;
            case ".css": type="text/css";break;
            case ".mjs": case ".js": type="text/javascript";break;
            case ".bcmap":case ".pfb":case ".wasm": type="application/octet-stream";break;
            case ".woff": type="font/woff";break;
            case ".woff2": type="font/woff2";break;
            case ".ttf": type="font/ttf";break;
            case ".svg": type="image/svg+xml";break;
            case ".jpg":case ".jpeg": type="image/jpeg";break;
            case ".png":case ".gif":case ".webp":case ".avif": type="image/"+Path.GetExtension(path).Substring(1);break;
            default:return;
        }
        byte[] bytes;
        if(Library.Image(path)){
            var file=Path.Combine(Library.Root,path);
            if(!File.Exists(file))return;
            try{bytes=File.ReadAllBytes(file);}catch(IOException){return;}
        } else {
            var entry=Program.Resources.GetEntry(path);
            if(entry==null)return;
            bytes=Read(entry);
        }
        e.Response=env.CreateWebResourceResponse(new MemoryStream(bytes),200,"OK","Content-Type: "+type+"\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\nContent-Security-Policy: default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; script-src 'self' 'unsafe-eval' 'sha256-qR4U4J3Ne5n0m3uNzGMB/tZ3TWJUf89OlxdXqjqALDM='; object-src 'none'; base-uri 'none'; connect-src 'self' blob:; worker-src 'self' blob:; frame-src 'none'");
    }
    static async Task<object> Recognize(string data,string engine) {
        var bytes=Convert.FromBase64String(data);
        if(bytes.Length>32000000)throw new Exception("页面图像过大。");
        if(engine!="tesseract"){
            try{
                var native=await WindowsText.Read(bytes);
                if(!String.IsNullOrWhiteSpace(native))return new {engine="windows",tsv=native};
                if(engine=="windows")throw new Exception("Windows OCR 没有识别出文字。");
            }catch(Exception){if(engine=="windows")throw;}
        }
        var exe=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"Tesseract-OCR","tesseract.exe");
        if(!File.Exists(exe))exe=@"C:\msys64\mingw64\bin\tesseract.exe";
        if(!File.Exists(exe))throw new Exception("未找到本地 Tesseract OCR，请安装中英文识别组件。");
        using(var process=new Process()){
            process.StartInfo=new ProcessStartInfo(exe,"stdin stdout -l chi_sim+eng --dpi 240 tsv"){
                UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=Path.GetDirectoryName(exe),
                RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,StandardOutputEncoding=Encoding.UTF8
            };
            process.Start();
            var output=process.StandardOutput.ReadToEndAsync();
            var errors=process.StandardError.ReadToEndAsync();
            try{
                await process.StandardInput.BaseStream.WriteAsync(bytes,0,bytes.Length);
                process.StandardInput.Close();
                if(await Task.WhenAny(output,Task.Delay(60000))!=output)throw new Exception("本页识别超时，请重试。");
                await errors;
                return new {engine="tesseract",tsv=await output};
            }finally{if(!process.HasExited)process.Kill();}
        }
    }
    async void Message(object sender, CoreWebView2WebMessageReceivedEventArgs e) {
        if(e.Source!=Origin)return;
        int id=0;
        try {
            var msg=Library.Json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
            id=(int)msg["id"];
            object value=null;
            switch((string)msg["action"]){
                case "frame":
#if TEST
                    File.AppendAllText("bounds.txt",String.Format("bounds {0} client {1} web {2} work {3} restore {4} normal {5} incl {6}\r\n",Bounds,ClientSize,view.Bounds,Screen.FromHandle(Handle).WorkingArea,RestoreBounds,normalSize,base.SizeFromClientSize(normalSize)));
#endif
                    value=new {integrated,maximized};break;
                case "launchFrame":
#if !TEST
                    Opacity=1;
#endif
                    break;
                case "timerBell":System.Media.SystemSounds.Asterisk.Play();break;
                case "desktopClock":
                    InitTray();
                    desktopClock.Sync((string)msg["phase"],Convert.ToInt64(msg["until"]),Convert.ToInt32(msg["remaining"]),Convert.ToInt32(msg["duration"]),(string)msg["color"]);
                    break;
#if TEST
                case "testClock":
                    if(msg.ContainsKey("preview"))desktopClock.Preview();
                    if(msg.ContainsKey("press"))desktopClock.TestPress();
                    if(msg.ContainsKey("hidden"))desktopClock.SetHidden((bool)msg["hidden"]);
                    value=new {background=desktopClock.ShouldShow(true),foreground=desktopClock.ShouldShow(false),seconds=desktopClock.Seconds,taskbar=normalTaskbar};
                    break;
#endif
                case "captureKey":SetCaptureKey(Convert.ToInt32(msg["key"]));break;
                case "minimize":WindowState=FormWindowState.Minimized;break;
                case "maximize":WindowState=IsZoomed(Handle)?FormWindowState.Normal:FormWindowState.Maximized;break;
                case "requestClose":BeginInvoke(new Action(Close));return;
                case "ocr":value=await Recognize((string)msg["data"],(string)msg["engine"]);break;
                case "preferences":value=catalog.settings;break;
                case "configure":value=catalog.Set(this,(string)msg["command"],(string)msg["value"]);break;
                case "scan":value=await catalog.Scan(msg.ContainsKey("source")?(string)msg["source"]:"");break;
                case "moveSource":
                    using(var pick=new FolderBrowserDialog{Description="选择迁移后的资料目录，仅扫描并预览"}){
                        if(pick.ShowDialog(this)==DialogResult.OK)value=await catalog.Scan((string)msg["source"],pick.SelectedPath,this);
                    }
                    break;
                case "mirror":value=await catalog.Backup(library.Snapshot,(bool)msg["full"],msg.ContainsKey("study")?(string)msg["study"]:null);break;
                case "load":value=library.Load();loaded=true;InitTray();break;
                case "save":value=library.Save((string)msg["data"]);break;
                case "upload":value=library.Upload((string)msg["ext"],(string)msg["data"]);break;
                case "prepareUpgrade":value=catalog.PrepareUpgrade((string)msg["seed"],library.Snapshot);break;
                case "portable":value=catalog.Portable(this,false,(string)msg["seed"],library.Snapshot);break;
                case "restorePackage":value=catalog.Portable(this,true,null,null);break;
                case "restoreSeed":value=new {idVault=catalog.settings.vaultId,seed=File.ReadAllText(Catalog.Seed)};break;
                case "restoreComplete":
                    if((string)msg["idVault"]!=catalog.settings.vaultId)throw new IOException("知识库不匹配");
                    File.Move(Catalog.Seed,Catalog.Seed+".applied");break;
                case "export":value=library.Export(this,msg.ContainsKey("study")?(string)msg["study"]:null);break;
                case "vault":value=Library.Root;break;
                case "research":
                    if(Program.ExtraVault)throw new Exception("当前连接仅用于主知识库。");
                    var shared=Path.Combine(Library.Root,"research.json");
                    if(msg.ContainsKey("data")){
                        var payload=Encoding.UTF8.GetBytes((string)msg["data"]);
                        if(payload.Length>32*1024*1024)throw new Exception("共享内容超过 32 MB，请减少资料范围。");
                        Library.Atomic(shared,s=>s.Write(payload,0,payload.Length));
                    }else if(File.Exists(shared))value=File.ReadAllText(shared);
                    break;
                case "saveReport":
                    string report=(string)msg["name"];
                    if(!Regex.IsMatch(report,@"^(Study\.json|ANote-\d{4,6}-\d\d-\d\d\.(md|csv))\z"))throw new Exception("报告名称无效。");
                    using(var output=new SaveFileDialog{FileName=report,Title="导出学习数据",Filter="学习数据|*"+Path.GetExtension(report)}){
                        if(output.ShowDialog(this)!=DialogResult.OK)break;
                        if(output.FileName.StartsWith(Library.Root+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new Exception("请保存到知识库目录外。");
                        var bytes=Encoding.UTF8.GetBytes((string)msg["data"]);
                        Library.Atomic(output.FileName,s=>s.Write(bytes,0,bytes.Length));
                    }
                    break;
                case "openVault":
                    using(var folder=new FolderBrowserDialog{Description="选择上级目录，将在新窗口打开或新建其中的 ANote-Library 知识库"}){
                        if(folder.ShowDialog(this)!=DialogResult.OK)break;
                        var target=Path.Combine(folder.SelectedPath,"ANote-Library");
                        if(String.Equals(target,Library.Root,StringComparison.OrdinalIgnoreCase))throw new Exception("当前已打开这个库。");
                        if(Directory.Exists(target)&&Directory.GetFileSystemEntries(target).Length>0&&!File.Exists(Path.Combine(target,"notes.json")))throw new Exception("目录已有其他内容，请选择另一个目录。");
                        var start=new ProcessStartInfo(Application.ExecutablePath){UseShellExecute=false};
                        start.EnvironmentVariables["ANOTE_EXTRA_VAULT"]=target;
                        Process.Start(start);
                    }
                    break;
                case "history":value=History.List((string)msg["note"]);break;
                case "snapshot":History.Save(Library.Json.Deserialize<Note>((string)msg["data"]),(bool)msg["pin"]);break;
                case "version":value=History.Read((string)msg["note"],(string)msg["key"]);break;
                case "pinVersion":History.Pin((string)msg["note"],(string)msg["key"],(bool)msg["pin"]);break;
                case "roamWeb":{
                    Uri address;
                    string raw=(string)msg["url"];
                    if(raw.Length>4096||!Uri.TryCreate(raw,UriKind.Absolute,out address)||
                       (address.Scheme!="https"&&address.Scheme!="http")||address.Host.Length==0||
                       address.UserInfo.Length>0||!address.IsWellFormedOriginalString())
                        throw new Exception("仅允许有效的 HTTP 或 HTTPS 网页地址");
#if TEST
                    value=address.AbsoluteUri;
#else
                    if(MessageBox.Show(this,"将在系统浏览器中访问以下地址，是否继续？\n\n"+address.AbsoluteUri,
                        "打开外部网页",MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)==DialogResult.Yes)
                        Process.Start(new ProcessStartInfo(address.AbsoluteUri){UseShellExecute=true});
#endif
                    break;
                }
                case "attachment":library.Download(this,(string)msg["path"],(string)msg["name"]);break;
                case "close":canClose=true;BeginInvoke(new Action(Close));return;
#if TEST
                case "testTrayCapture":captureItem.PerformClick();break;
                case "testWidth":
                    Width=(int)Math.Round((int)msg["width"]*GetDpiForWindow(Handle)/96.0);break;
                case "pointer":
                    await view.CoreWebView2.CallDevToolsProtocolMethodAsync("Input.dispatchMouseEvent",Library.Json.Serialize(msg["event"]));
                    break;
                case "checkExclusions":
                    if(Directory.Exists(Path.Combine(catalog.settings.target,"Sources"))||File.Exists(Path.Combine(catalog.settings.target,"Books.json"))||File.Exists(Path.Combine(catalog.settings.target,"Study.json")))
                        throw new Exception("Unexpected optional backup");
                    break;
                case "display":
                    int dpi=GetDpiForWindow(Handle);
                    int awareness=GetAwarenessFromDpiAwarenessContext(GetWindowDpiAwarenessContext(Handle));
                    File.WriteAllText("display.txt",String.Format("Awareness={0} DPI={1} Client={2} Web={3}",awareness,dpi,ClientSize,msg["data"]));
                    using(var stream=File.Create(msg.ContainsKey("roamShot")?"roam.png":msg.ContainsKey("graphShot")?"graph.png":msg.ContainsKey("projectShot")?"project.png":msg.ContainsKey("fullShelf")?"full-shelf.png":msg.ContainsKey("slimShelf")?"slim-shelf.png":msg.ContainsKey("symbolShot")?"symbol.png":msg.ContainsKey("identityShot")?"identity.png":msg.ContainsKey("unfoldShot")?"unfold.png":msg.ContainsKey("layoutShot")?"layout.png":msg.ContainsKey("sage")?"sage.png":msg.ContainsKey("walnut")?"walnut.png":msg.ContainsKey("night")?"night.png":msg.ContainsKey("lift")?"lift.png":msg.ContainsKey("studio")?"studio.png":msg.ContainsKey("hub")?"hub.png":msg.ContainsKey("planner")?"planner.png":msg.ContainsKey("dayDesk")?"today.png":msg.ContainsKey("clock")?"clock.png":msg.ContainsKey("card")?"card.png":msg.ContainsKey("appearance")?"appearance.png":msg.ContainsKey("stacks")?"stacks.png":msg.ContainsKey("stage")?"stage.png":msg.ContainsKey("sidebar")?"sidebar.png":msg.ContainsKey("menu")?"menu.png":msg.ContainsKey("table")?"table.png":msg.ContainsKey("manual")?"manual.png":"preview.png"))
                        await view.CoreWebView2.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,stream);
                    value=new {dpi,awareness};
                    break;
                case "done":File.WriteAllText("result.txt",(string)msg["data"]);canClose=true;BeginInvoke(new Action(Close));return;
#endif
                default:throw new Exception("未知操作");
            }
            view.CoreWebView2.PostWebMessageAsJson(Library.Json.Serialize(new {id,value}));
        } catch(Exception ex) {view.CoreWebView2.PostWebMessageAsJson(Library.Json.Serialize(new {id,error=ex.Message}));}
    }
}

