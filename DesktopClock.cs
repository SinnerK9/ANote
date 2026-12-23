using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using System.Runtime.InteropServices;

// The editor owns the timer. This window only displays its deadline.
sealed class DesktopClock : Form {
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    readonly Form main;
    readonly Timer pulse=new Timer{Interval=300};
    readonly ToolStripMenuItem option;
    string phase="idle";
    long until;
    int remaining,duration,shown=-1;
    bool placed,hidden;
    Point drag;
    readonly Action restore;
    const int W=272,H=316;
    public event Action<string> Toggle;
    int corner;
    Point origin;
    Rectangle initial;
    float dpiScale=1;
    bool moving;
    Color accent;
    protected override bool ShowWithoutActivation {get{return true;}}
    protected override CreateParams CreateParams {
        get{var cp=base.CreateParams;cp.ExStyle|=0x08000080;return cp;}
    }
    public DesktopClock(Form window,ToolStripMenuItem item,Action returnToApp){
        restore=returnToApp;
        main=window;option=item;
        FormBorderStyle=FormBorderStyle.None;ShowInTaskbar=false;StartPosition=FormStartPosition.Manual;
        TopMost=true;DoubleBuffered=true;AutoScaleMode=AutoScaleMode.None;Text="ANote · 专注";
        option.Click+=(s,e)=>SetHidden(!hidden);
        pulse.Tick+=(s,e)=>RefreshClock();
        SizeChanged+=(s,e)=>Round();
    }
    void Round(){
        if(Width<10||Height<10)return;
        using(var p=new GraphicsPath()){
            int d=Width/6;
            p.AddArc(0,0,d,d,180,90);p.AddArc(Width-d,0,d,d,270,90);
            p.AddArc(Width-d,Height-d,d,d,0,90);p.AddArc(0,Height-d,d,d,90,90);
            p.CloseFigure();var old=Region;Region=new Region(p);if(old!=null)old.Dispose();
        }
    }
    public void Sync(string next,long end,int seconds,int total,string color){
        if(next=="running"&&(phase=="idle"||phase=="done"))hidden=false;
        phase=next;until=end;remaining=seconds;duration=Math.Max(1,total);
        accent=System.Text.RegularExpressions.Regex.IsMatch(color??"","^#[0-9a-fA-F]{6}$")?ColorTranslator.FromHtml(color):Color.Teal;
        option.Enabled=phase=="running"||phase=="paused";
        SetHidden(hidden);
    }
    public void SetHidden(bool value){
        hidden=value;option.Checked=!value;
        pulse.Enabled=option.Enabled&&!hidden;
        shown=-1;RefreshClock();
    }
    public int Seconds {
        get{return phase=="running"?(int)Math.Max(0,Math.Ceiling((until-(DateTime.UtcNow.Ticks-621355968000000000L)/10000)/1000.0)):remaining;}
    }
    public bool ShouldShow(bool background){return background&&pulse.Enabled&&Seconds>0;}
    void RefreshClock(){
        bool background=main.WindowState==FormWindowState.Minimized||GetForegroundWindow()!=main.Handle;
        if(!ShouldShow(background)){if(Visible)Hide();return;}
#if !TEST
        if(!Visible){
            if(!placed){
                var area=Screen.FromControl(main).WorkingArea;
                float scale=1;
                using(var g=main.CreateGraphics())scale=g.DpiX/96f;
                dpiScale=scale;
                ClientSize=new Size((int)(W*scale),(int)(H*scale));
                Location=new Point(area.Right-Width-28,area.Bottom-Height-28);placed=true;
            }
            ClampPosition();Show();
        }
#endif
        if(shown!=Seconds){shown=Seconds;Invalidate();}
    }
    void ClampPosition(){
        var area=Screen.FromRectangle(Bounds).WorkingArea;
        Location=new Point(Math.Max(area.Left,Math.Min(Left,area.Right-Width)),Math.Max(area.Top,Math.Min(Top,area.Bottom-Height)));
    }
    int Hit(Point p){
        float x=p.X*W/(float)Width,y=p.Y*H/(float)Height;
        if((x<18||x>W-18)&&(y<18||y>H-18))return 4+(x>W/2?1:0)+(y>H/2?2:0);
        if(y<50&&x>W-50)return 1;
        if(y<50&&x<50)return 2;
        if((x-136)*(x-136)+(y-208)*(y-208)<85*85)return 3;
        return 0;
    }
    void ResizeTo(Point cursor){
        bool right=(corner&1)!=0,bottom=(corner&2)!=0;
        double dx=(cursor.X-origin.X)*(right?1:-1),dy=(cursor.Y-origin.Y)*(bottom?1:-1);
        double width=initial.Width+(dx*W+dy*H)*W/(W*W+H*H);
        var area=Screen.FromRectangle(initial).WorkingArea;
        int limit=Math.Min(right?area.Right-initial.Left:initial.Right-area.Left,(bottom?area.Bottom-initial.Top:initial.Bottom-area.Top)*W/H);
        int w=(int)Math.Min(limit,Math.Max(184*dpiScale,Math.Min(570*dpiScale,width)));
        if(w<100)return;
        int h=(int)Math.Round(w*H/(double)W);
        Bounds=new Rectangle(right?initial.Left:initial.Right-w,bottom?initial.Top:initial.Bottom-h,w,h);
        Invalidate();
    }
    protected override void OnMouseDown(MouseEventArgs e){
        if(e.Button!=MouseButtons.Left)return;
        int hit=Hit(e.Location);
        if(hit==1){SetHidden(true);return;}
        if(hit==2){restore();return;}
        if(hit==3){if(Toggle!=null&&Seconds>0)Toggle(phase);return;}
        corner=hit;initial=Bounds;origin=Cursor.Position;
        drag=e.Location;moving=true;Capture=true;
    }
    protected override void OnMouseMove(MouseEventArgs e){
        int hit=moving?corner:Hit(e.Location);
        Cursor=hit>=4?(hit==4||hit==7?Cursors.SizeNWSE:Cursors.SizeNESW):hit>0?Cursors.Hand:Cursors.SizeAll;
        if(!moving||!Capture||e.Button!=MouseButtons.Left)return;
        if(corner>=4)ResizeTo(Cursor.Position);
        else Location=new Point(Cursor.Position.X-drag.X,Cursor.Position.Y-drag.Y);
    }
    protected override void OnMouseUp(MouseEventArgs e){moving=false;Capture=false;ClampPosition();}
    protected override void OnMouseCaptureChanged(EventArgs e){if(!Capture)moving=false;base.OnMouseCaptureChanged(e);}
#if TEST
    public void TestPress(){
        OnMouseDown(new MouseEventArgs(MouseButtons.Left,1,Width/2,Height*208/H,0));
    }
    public void Preview(){
        ClientSize=new Size(W*3/2,H*3/2);
        if(Hit(new Point(45,45))!=2||Hit(new Point(365,45))!=1||Hit(new Point(204,312))!=3||Hit(new Point(395,460))!=7)throw new Exception("Clock hit test");
        using(var image=new Bitmap(Width,Height))
        using(var graphics=Graphics.FromImage(image)){
            OnPaint(new PaintEventArgs(graphics,ClientRectangle));
            using(var mask=new Region(ClientRectangle)){
                mask.Exclude(Region);
                graphics.CompositingMode=CompositingMode.SourceCopy;
                graphics.FillRegion(Brushes.Transparent,mask);
            }
            image.Save("desktop-clock.png",System.Drawing.Imaging.ImageFormat.Png);
        }
    }
#endif
    protected override void OnPaint(PaintEventArgs e){
        var g=e.Graphics;g.SmoothingMode=SmoothingMode.AntiAlias;
        g.ScaleTransform(Width/(float)W,Height/(float)H);
        int left=Seconds;
        bool urgent=left<=60&&phase=="running";
        Color baseColor=urgent?Color.FromArgb(159,56,25):accent;
        g.Clear(Color.FromArgb(16+baseColor.R/3,20+baseColor.G/3,24+baseColor.B/3));
        Color light=urgent?Color.FromArgb(255,218,137):Color.FromArgb(154+accent.R/3,160+accent.G/3,156+accent.B/3);
        string digits=(left>=3600?(left/3600).ToString("00")+":":"")+(left/60%60).ToString("00")+":"+(left%60).ToString("00");
        float ratio=Math.Min(1,left/(float)duration);
        using(var track=new Pen(Color.FromArgb(56,Color.White),7))
        using(var arc=new Pen(light,7))
        using(var hand=new Pen(light,3))
        using(var thin=new Pen(Color.FromArgb(130,Color.White),1.4f))
        using(var cross=new Pen(Color.White,1.8f))
        using(var brush=new SolidBrush(light))
        using(var tint=new SolidBrush(Color.FromArgb(30,Color.White)))
        using(var small=new Font("Microsoft YaHei UI",18,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var large=new Font("Segoe UI",digits.Length>8?39:digits.Length>5?50:64,FontStyle.Bold,GraphicsUnit.Pixel))
        using(var center=new StringFormat{Alignment=StringAlignment.Center,LineAlignment=StringAlignment.Center}){
            g.DrawString(phase=="paused"?"已暂停":urgent?"最后一分钟":"专注中",small,brush,136,29,center);
            g.DrawString(digits,large,Brushes.White,136,79,center);
            g.DrawLine(cross,237,22,250,35);g.DrawLine(cross,250,22,237,35);
            g.DrawLines(cross,new[]{new Point(22,30),new Point(22,22),new Point(30,22)});
            g.DrawLines(cross,new[]{new Point(28,36),new Point(36,36),new Point(36,28)});
            g.DrawLine(cross,22,22,36,36);
            arc.StartCap=arc.EndCap=LineCap.Round;
            g.DrawEllipse(track,53,125,166,166);
            g.DrawArc(arc,53,125,166,166,-90,360f*ratio);
            var state=g.Save();g.TranslateTransform(136,208);
            for(int i=0;i<60;i++){
                g.DrawLine(i%5==0?cross:thin,0,-73,0,i%5==0?-62:-69);
                g.RotateTransform(6);
            }
            g.RotateTransform(360*ratio);
            hand.EndCap=LineCap.Round;
            g.DrawLine(hand,0,-33,0,-58);
            g.Restore(state);
            g.FillEllipse(tint,106,178,60,60);
            if(phase=="paused")g.FillPolygon(brush,new[]{new Point(129,196),new Point(148,208),new Point(129,220)});
            else {g.FillRectangle(brush,127,197,6,22);g.FillRectangle(brush,139,197,6,22);}
            for(int i=0;i<2;i++){
                int d=10+i*6;
                g.DrawLine(thin,W-d-9,H-9,W-9,H-d-9);
                g.DrawLine(thin,d+9,H-9,9,H-d-9);
            }
        }
    }
    protected override void Dispose(bool disposing){if(disposing)pulse.Dispose();base.Dispose(disposing);}
}
