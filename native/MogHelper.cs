// MOG yerel yardımcısı (C# / .NET Framework 4, C# 5 uyumlu).
// Electron ana süreci ile stdin/stdout üzerinden satır tabanlı JSON konuşur.
// Derleme:  %WINDIR%\Microsoft.NET\Framework64\v4.0.30319\csc.exe /optimize+ /platform:x64
//           /r:System.Web.Extensions.dll /r:System.Windows.Forms.dll /out:MogHelper.exe MogHelper.cs
// Güvenlik: Windows yetki sınırlarını AŞMAZ. Yönetici yetkili pencerelerde işlem reddedilir ve nedeni bildirilir.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

static class Native
{
    public delegate bool EnumWindowsProc(IntPtr h, IntPtr l);
    public delegate IntPtr HookProc(int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool EnumWindows(EnumWindowsProc p, IntPtr l);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] public static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr h, StringBuilder sb, int max);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetClassName(IntPtr h, StringBuilder sb, int max);
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr h, int idx);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr h, int idx, IntPtr v);
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int hh, uint flags);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindow(string cls, string title);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern IntPtr FindWindowEx(IntPtr parent, IntPtr after, string cls, string title);
    [DllImport("user32.dll")] public static extern IntPtr SendMessageTimeout(IntPtr h, uint msg, IntPtr w, IntPtr l, uint flags, uint timeout, out IntPtr res);
    [DllImport("user32.dll")] public static extern IntPtr SetParent(IntPtr child, IntPtr parent);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern IntPtr MonitorFromWindow(IntPtr h, uint flags);
    [DllImport("user32.dll")] public static extern bool GetMonitorInfo(IntPtr m, ref MONITORINFO mi);
    [DllImport("user32.dll")] public static extern int GetSystemMetrics(int i);
    [DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll")] public static extern IntPtr SetWindowsHookEx(int id, HookProc p, IntPtr mod, uint tid);
    [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hook, int code, IntPtr w, IntPtr l);
    [DllImport("user32.dll")] public static extern bool UnhookWindowsHookEx(IntPtr hook);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int attr, out int val, int size);
    [DllImport("kernel32.dll")] public static extern IntPtr OpenProcess(uint access, bool inherit, uint pid);
    [DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode)] public static extern bool QueryFullProcessImageName(IntPtr p, uint flags, StringBuilder sb, ref int size);
    [DllImport("kernel32.dll")] public static extern IntPtr GetModuleHandle(string name);
    [DllImport("kernel32.dll")] public static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS s);
    [DllImport("advapi32.dll")] public static extern bool OpenProcessToken(IntPtr p, uint access, out IntPtr token);
    [DllImport("advapi32.dll")] public static extern bool GetTokenInformation(IntPtr token, int cls, out int info, int len, out int ret);
    [DllImport("shell32.dll")] public static extern UIntPtr SHAppBarMessage(uint msg, ref APPBARDATA d);
    [DllImport("ole32.dll")] public static extern int PropVariantClear(ref PROPVARIANT pv);

    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] public struct MONITORINFO { public int cbSize; public RECT rcMonitor; public RECT rcWork; public uint dwFlags; }
    [StructLayout(LayoutKind.Sequential)] public struct SYSTEM_POWER_STATUS { public byte ACLineStatus; public byte BatteryFlag; public byte BatteryLifePercent; public byte SystemStatusFlag; public int BatteryLifeTime; public int BatteryFullLifeTime; }
    [StructLayout(LayoutKind.Sequential)] public struct APPBARDATA { public uint cbSize; public IntPtr hWnd; public uint uCallbackMessage; public uint uEdge; public RECT rc; public IntPtr lParam; }
    [StructLayout(LayoutKind.Sequential)] public struct KBDLLHOOKSTRUCT { public uint vkCode; public uint scanCode; public uint flags; public uint time; public IntPtr extra; }
    [StructLayout(LayoutKind.Sequential)] public struct PROPERTYKEY { public Guid fmtid; public uint pid; }
    [StructLayout(LayoutKind.Sequential)] public struct PROPVARIANT { public ushort vt; public ushort r1; public ushort r2; public ushort r3; public IntPtr p; public IntPtr p2; }
}

// ---- Windows Core Audio COM ----
[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class MMDeviceEnumeratorCom { }
[ComImport, Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator
{
    int EnumAudioEndpoints(int dataFlow, int stateMask, out IMMDeviceCollection devices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    int GetDevice([MarshalAs(UnmanagedType.LPWStr)] string id, out IMMDevice dev);
    int RegisterEndpointNotificationCallback(IntPtr p);
    int UnregisterEndpointNotificationCallback(IntPtr p);
}
[ComImport, Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceCollection { int GetCount(out int n); int Item(int i, out IMMDevice d); }
[ComImport, Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice
{
    int Activate(ref Guid iid, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object iface);
    int OpenPropertyStore(int access, out IPropertyStore props);
    int GetId([MarshalAs(UnmanagedType.LPWStr)] out string id);
    int GetState(out int state);
}
[ComImport, Guid("886D8EEB-8CF2-4446-8D02-CDBA1DBDCF99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IPropertyStore
{
    int GetCount(out int c);
    int GetAt(int i, out Native.PROPERTYKEY k);
    int GetValue(ref Native.PROPERTYKEY key, out Native.PROPVARIANT v);
    int SetValue(ref Native.PROPERTYKEY key, ref Native.PROPVARIANT v);
    int Commit();
}
[ComImport, Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume
{
    int RegisterControlChangeNotify(IntPtr p);
    int UnregisterControlChangeNotify(IntPtr p);
    int GetChannelCount(out uint c);
    int SetMasterVolumeLevel(float l, ref Guid ctx);
    int SetMasterVolumeLevelScalar(float l, ref Guid ctx);
    int GetMasterVolumeLevel(out float l);
    int GetMasterVolumeLevelScalar(out float l);
    int SetChannelVolumeLevel(uint ch, float l, ref Guid ctx);
    int SetChannelVolumeLevelScalar(uint ch, float l, ref Guid ctx);
    int GetChannelVolumeLevel(uint ch, out float l);
    int GetChannelVolumeLevelScalar(uint ch, out float l);
    int SetMute([MarshalAs(UnmanagedType.Bool)] bool m, ref Guid ctx);
    int GetMute([MarshalAs(UnmanagedType.Bool)] out bool m);
}

static class Audio
{
    static Guid IID_Volume = new Guid("5CDF2C82-841E-4546-9722-0CF74078229A");
    static IMMDevice DefaultDevice()
    {
        IMMDeviceEnumerator e = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
        IMMDevice d;
        Marshal.ThrowExceptionForHR(e.GetDefaultAudioEndpoint(0, 1, out d)); // render, multimedia
        return d;
    }
    static IAudioEndpointVolume Vol(IMMDevice d)
    {
        object o;
        Guid iid = IID_Volume;
        Marshal.ThrowExceptionForHR(d.Activate(ref iid, 23, IntPtr.Zero, out o));
        return (IAudioEndpointVolume)o;
    }
    static string Name(IMMDevice d)
    {
        try
        {
            IPropertyStore ps; d.OpenPropertyStore(0, out ps);
            Native.PROPERTYKEY k = new Native.PROPERTYKEY();
            k.fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"); k.pid = 14;
            Native.PROPVARIANT v; ps.GetValue(ref k, out v);
            string s = v.vt == 31 ? Marshal.PtrToStringUni(v.p) : "";
            Native.PropVariantClear(ref v);
            return s;
        }
        catch { return ""; }
    }
    public static Dictionary<string, object> Get()
    {
        IMMDevice d = DefaultDevice();
        IAudioEndpointVolume v = Vol(d);
        float lvl; bool mute;
        v.GetMasterVolumeLevelScalar(out lvl); v.GetMute(out mute);
        List<object> names = new List<object>();
        try
        {
            IMMDeviceEnumerator e = (IMMDeviceEnumerator)new MMDeviceEnumeratorCom();
            IMMDeviceCollection col; e.EnumAudioEndpoints(0, 1, out col);
            int n; col.GetCount(out n);
            for (int i = 0; i < n; i++) { IMMDevice dev; col.Item(i, out dev); names.Add(Name(dev)); }
        }
        catch { }
        Dictionary<string, object> r = new Dictionary<string, object>();
        r["volume"] = (int)Math.Round(lvl * 100); r["muted"] = mute; r["device"] = Name(d); r["devices"] = names;
        return r;
    }
    public static void SetVolume(int v) { Guid g = Guid.Empty; Marshal.ThrowExceptionForHR(Vol(DefaultDevice()).SetMasterVolumeLevelScalar(Math.Max(0, Math.Min(100, v)) / 100f, ref g)); }
    public static void SetMute(bool m) { Guid g = Guid.Empty; Marshal.ThrowExceptionForHR(Vol(DefaultDevice()).SetMute(m, ref g)); }
}

static class Shell
{
    static string StateFile { get { return Path.Combine(Path.GetTempPath(), "mog-shell.state"); } }
    static IntPtr Tray() { return Native.FindWindow("Shell_TrayWnd", null); }
    static IntPtr IconList()
    {
        IntPtr found = IntPtr.Zero;
        IntPtr prog = Native.FindWindow("Progman", null);
        IntPtr dv = Native.FindWindowEx(prog, IntPtr.Zero, "SHELLDLL_DefView", null);
        if (dv == IntPtr.Zero)
        {
            Native.EnumWindows(delegate (IntPtr h, IntPtr l)
            {
                IntPtr d = Native.FindWindowEx(h, IntPtr.Zero, "SHELLDLL_DefView", null);
                if (d != IntPtr.Zero) { dv = d; return false; }
                return true;
            }, IntPtr.Zero);
        }
        if (dv != IntPtr.Zero) found = Native.FindWindowEx(dv, IntPtr.Zero, "SysListView32", null);
        return found;
    }
    static uint GetAppBarState()
    {
        Native.APPBARDATA d = new Native.APPBARDATA(); d.cbSize = (uint)Marshal.SizeOf(typeof(Native.APPBARDATA)); d.hWnd = Tray();
        return (uint)Native.SHAppBarMessage(4, ref d);
    }
    static void SetAppBarState(uint s)
    {
        Native.APPBARDATA d = new Native.APPBARDATA(); d.cbSize = (uint)Marshal.SizeOf(typeof(Native.APPBARDATA)); d.hWnd = Tray(); d.lParam = (IntPtr)s;
        Native.SHAppBarMessage(10, ref d);
    }
    static void EachTray(Action<IntPtr> a)
    {
        IntPtr t = Tray(); if (t != IntPtr.Zero) a(t);
        IntPtr s = IntPtr.Zero;
        while ((s = Native.FindWindowEx(IntPtr.Zero, s, "Shell_SecondaryTrayWnd", null)) != IntPtr.Zero) a(s);
    }
    public static bool Hidden = false;
    public static void Hide()
    {
        if (!File.Exists(StateFile)) File.WriteAllText(StateFile, GetAppBarState().ToString());
        SetAppBarState(1);               // görev çubuğu otomatik gizle: çalışma alanı boşluğunu kaldırır
        EachTray(delegate (IntPtr h) { Native.ShowWindow(h, 0); });
        IntPtr il = IconList(); if (il != IntPtr.Zero) Native.ShowWindow(il, 0);
        Hidden = true;
    }
    public static void Reassert()
    {
        if (!Hidden) return;
        EachTray(delegate (IntPtr h) { if (Native.IsWindowVisible(h)) Native.ShowWindow(h, 0); });
    }
    public static void Restore()
    {
        uint prev = 0;
        bool had = File.Exists(StateFile);
        if (had) { try { prev = uint.Parse(File.ReadAllText(StateFile)); } catch { } }
        EachTray(delegate (IntPtr h) { Native.ShowWindow(h, 5); });
        IntPtr il = IconList(); if (il != IntPtr.Zero) Native.ShowWindow(il, 5);
        if (had) { SetAppBarState(prev & 1); try { File.Delete(StateFile); } catch { } }
        Hidden = false;
    }
    public static bool HasState() { return File.Exists(StateFile); }
}

static class Wins
{
    const int GWL_EXSTYLE = -20, GWL_STYLE = -16;
    static bool Elevated(IntPtr h)
    {
        uint pid; Native.GetWindowThreadProcessId(h, out pid);
        IntPtr p = Native.OpenProcess(0x1000, false, pid);
        if (p == IntPtr.Zero) return true;
        try
        {
            IntPtr tok; if (!Native.OpenProcessToken(p, 8, out tok)) return true;
            int el, ret; bool ok = Native.GetTokenInformation(tok, 20, out el, 4, out ret);
            Native.CloseHandle(tok);
            return ok && el != 0 && !Program.SelfElevated;
        }
        finally { Native.CloseHandle(p); }
    }
    static string ExeOf(IntPtr h)
    {
        uint pid; Native.GetWindowThreadProcessId(h, out pid);
        IntPtr p = Native.OpenProcess(0x1000, false, pid);
        if (p == IntPtr.Zero) return "";
        try { StringBuilder sb = new StringBuilder(1024); int n = 1024; return Native.QueryFullProcessImageName(p, 0, sb, ref n) ? sb.ToString() : ""; }
        finally { Native.CloseHandle(p); }
    }
    static string Text(IntPtr h) { StringBuilder sb = new StringBuilder(512); Native.GetWindowText(h, sb, 512); return sb.ToString(); }
    static string Cls(IntPtr h) { StringBuilder sb = new StringBuilder(128); Native.GetClassName(h, sb, 128); return sb.ToString(); }
    public static List<object> List()
    {
        List<object> res = new List<object>();
        IntPtr fg = Native.GetForegroundWindow();
        Native.EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (!Native.IsWindowVisible(h) && !Native.IsIconic(h)) return true;
            string title = Text(h); if (title.Length == 0) return true;
            long ex = Native.GetWindowLongPtr(h, GWL_EXSTYLE).ToInt64();
            bool tool = (ex & 0x80) != 0, app = (ex & 0x40000) != 0;
            if (tool && !app) return true;
            if (Native.GetWindow(h, 4) != IntPtr.Zero && !app) return true; // sahipli pencereler
            int cloaked; Native.DwmGetWindowAttribute(h, 14, out cloaked, 4); if (cloaked != 0) return true;
            string cls = Cls(h);
            if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd" || cls == "Shell_SecondaryTrayWnd" || cls == "Windows.UI.Core.CoreWindow") return true;
            Dictionary<string, object> w = new Dictionary<string, object>();
            w["hwnd"] = h.ToInt64(); w["title"] = title; w["exe"] = ExeOf(h); w["minimized"] = Native.IsIconic(h);
            w["focused"] = (h == fg); w["elevated"] = Elevated(h);
            res.Add(w);
            return true;
        }, IntPtr.Zero);
        return res;
    }
    public static void Focus(IntPtr h)
    {
        if (Native.IsIconic(h)) Native.ShowWindow(h, 9);
        Native.keybd_event(0x12, 0, 0, UIntPtr.Zero); // Alt: ön plan kilidini aşmak için standart yöntem
        Native.SetForegroundWindow(h);
        Native.keybd_event(0x12, 0, 2, UIntPtr.Zero);
    }
    public static void Action(IntPtr h, string a)
    {
        if (a != "focus" && Elevated(h)) throw new Exception("erişim reddedildi: pencere daha yüksek yetkiyle çalışıyor");
        if (a == "focus") { if (Elevated(h)) { /* odaklama yine de denenir */ } Focus(h); }
        else if (a == "close") { if (!Native.PostMessage(h, 0x0010, IntPtr.Zero, IntPtr.Zero)) throw new Exception("erişim reddedildi"); }
        else if (a == "minimize") Native.ShowWindow(h, 6);
        else if (a == "maximize") Native.ShowWindow(h, 3);
        else if (a == "restore") Native.ShowWindow(h, 9);
        else throw new Exception("Bilinmeyen eylem: " + a);
    }
    public static void Move(IntPtr h, int x, int y, int w, int hh)
    {
        if (Elevated(h)) throw new Exception("erişim reddedildi: pencere daha yüksek yetkiyle çalışıyor");
        Native.ShowWindow(h, 9);
        Native.SetWindowPos(h, IntPtr.Zero, x, y, w, hh, 0x0014); // NOZORDER|NOACTIVATE
    }
    public static object Fullscreen(HashSet<long> own)
    {
        IntPtr fg = Native.GetForegroundWindow();
        Dictionary<string, object> r = new Dictionary<string, object>(); r["fullscreen"] = false;
        if (fg == IntPtr.Zero || own.Contains(fg.ToInt64())) return r;
        string cls = Cls(fg);
        if (cls == "Progman" || cls == "WorkerW" || cls == "Shell_TrayWnd") return r;
        if (Native.IsZoomed(fg)) return r; // normal büyütülmüş pencere
        Native.RECT wr; Native.GetWindowRect(fg, out wr);
        Native.MONITORINFO mi = new Native.MONITORINFO(); mi.cbSize = Marshal.SizeOf(typeof(Native.MONITORINFO));
        Native.GetMonitorInfo(Native.MonitorFromWindow(fg, 2), ref mi);
        long style = Native.GetWindowLongPtr(fg, GWL_STYLE).ToInt64();
        bool covers = wr.Left <= mi.rcMonitor.Left && wr.Top <= mi.rcMonitor.Top && wr.Right >= mi.rcMonitor.Right && wr.Bottom >= mi.rcMonitor.Bottom;
        r["fullscreen"] = covers && (style & 0xC00000) != 0xC00000;
        return r;
    }
    public static void Attach(IntPtr h, int x, int y, int w, int hh)
    {
        IntPtr prog = Native.FindWindow("Progman", null), res;
        Native.SendMessageTimeout(prog, 0x052C, IntPtr.Zero, IntPtr.Zero, 0, 1000, out res);
        IntPtr worker = IntPtr.Zero;
        Native.EnumWindows(delegate (IntPtr t, IntPtr l)
        {
            if (Native.FindWindowEx(t, IntPtr.Zero, "SHELLDLL_DefView", null) != IntPtr.Zero)
                worker = Native.FindWindowEx(IntPtr.Zero, t, "WorkerW", null);
            return true;
        }, IntPtr.Zero);
        if (worker == IntPtr.Zero) worker = Native.FindWindowEx(prog, IntPtr.Zero, "WorkerW", null); // Windows 11 24H2+
        if (worker == IntPtr.Zero) worker = prog;
        long st = Native.GetWindowLongPtr(h, GWL_STYLE).ToInt64();
        st = (st & ~0x80000000L) | 0x40000000L; // POPUP kaldır, CHILD ekle
        Native.SetWindowLongPtr(h, GWL_STYLE, new IntPtr(st));
        Native.SetParent(h, worker);
        int vx = Native.GetSystemMetrics(76), vy = Native.GetSystemMetrics(77);
        Native.SetWindowPos(h, IntPtr.Zero, x - vx, y - vy, w, hh, 0x0054); // NOZORDER|NOACTIVATE|SHOWWINDOW
    }
    public static object NowPlaying()
    {
        string title = null; string source = null;
        Native.EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (!Native.IsWindowVisible(h)) return true;
            string t = Text(h); if (t.Length == 0) return true;
            string exe = Path.GetFileName(ExeOf(h)).ToLowerInvariant();
            if (exe == "spotify.exe" && t.Contains(" - ") && !t.StartsWith("Spotify")) { title = t; source = "Spotify"; return false; }
            if (title == null && (exe == "chrome.exe" || exe == "msedge.exe" || exe == "firefox.exe") && t.Contains(" - YouTube")) { title = t.Substring(0, t.IndexOf(" - YouTube")); source = "YouTube"; }
            return true;
        }, IntPtr.Zero);
        Dictionary<string, object> r = new Dictionary<string, object>();
        r["title"] = title ?? "Medya oynatılmıyor"; r["playing"] = title != null; r["source"] = source;
        return r;
    }
}

static class AltTab
{
    static IntPtr hook = IntPtr.Zero;
    static Native.HookProc proc = Callback; // GC'den korunur
    public static bool Enabled = false;
    static bool open = false;
    static IntPtr Callback(int code, IntPtr w, IntPtr l)
    {
        if (code >= 0 && Enabled)
        {
            Native.KBDLLHOOKSTRUCT k = (Native.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(l, typeof(Native.KBDLLHOOKSTRUCT));
            int msg = w.ToInt32();
            bool down = msg == 0x100 || msg == 0x104, up = msg == 0x101 || msg == 0x105;
            bool altDown = (k.flags & 0x20) != 0;
            if (k.vkCode == 0x09 && altDown && down)
            {
                Dictionary<string, object> d = new Dictionary<string, object>();
                if (!open) { open = true; d["type"] = "open"; }
                else { d["type"] = "next"; d["dir"] = (Native.GetAsyncKeyState(0x10) & 0x8000) != 0 ? -1 : 1; }
                Program.Emit("alttab", d);
                return (IntPtr)1;
            }
            if (k.vkCode == 0x09 && up && open) return (IntPtr)1;
            if (open && up && (k.vkCode == 0x12 || k.vkCode == 0xA4 || k.vkCode == 0xA5))
            {
                open = false;
                Dictionary<string, object> d = new Dictionary<string, object>(); d["type"] = "commit";
                Program.Emit("alttab", d);
            }
        }
        return Native.CallNextHookEx(hook, code, w, l);
    }
    public static void Start()
    {
        Thread t = new Thread(delegate ()
        {
            hook = Native.SetWindowsHookEx(13, proc, Native.GetModuleHandle(null), 0);
            Application.Run(); // düşük seviyeli kanca için mesaj döngüsü
        });
        t.SetApartmentState(ApartmentState.STA); t.IsBackground = true; t.Start();
    }
}

static class Program
{
    public static bool SelfElevated = false;
    static JavaScriptSerializer js = new JavaScriptSerializer();
    static object outLock = new object();
    static void Write(object o) { lock (outLock) { Console.Out.WriteLine(js.Serialize(o)); Console.Out.Flush(); } }
    public static void Emit(string ev, object data) { Dictionary<string, object> m = new Dictionary<string, object>(); m["event"] = ev; m["data"] = data; Write(m); }
    static long L(Dictionary<string, object> a, string k) { return Convert.ToInt64(a[k]); }

    static object Handle(string cmd, Dictionary<string, object> a)
    {
        switch (cmd)
        {
            case "windows": return Wins.List();
            case "winAction": Wins.Action(new IntPtr(L(a, "hwnd")), (string)a["action"]); return true;
            case "moveWin": Wins.Move(new IntPtr(L(a, "hwnd")), (int)L(a, "x"), (int)L(a, "y"), (int)L(a, "w"), (int)L(a, "h")); return true;
            case "volGet": return Audio.Get();
            case "volSet": Audio.SetVolume((int)L(a, "v")); return true;
            case "muteSet": Audio.SetMute((bool)a["m"]); return true;
            case "battery":
                {
                    Native.SYSTEM_POWER_STATUS s; Native.GetSystemPowerStatus(out s);
                    Dictionary<string, object> r = new Dictionary<string, object>();
                    r["has"] = s.BatteryFlag != 128 && s.BatteryLifePercent != 255; r["level"] = (int)s.BatteryLifePercent; r["charging"] = s.ACLineStatus == 1;
                    return r;
                }
            case "nowPlaying": return Wins.NowPlaying();
            case "mediaKey":
                {
                    string c = (string)a["cmd"]; byte vk = c == "next" ? (byte)0xB0 : c == "prev" ? (byte)0xB1 : (byte)0xB3;
                    Native.keybd_event(vk, 0, 0, UIntPtr.Zero); Native.keybd_event(vk, 0, 2, UIntPtr.Zero); return true;
                }
            case "winKey": Native.keybd_event(0x5B, 0, 0, UIntPtr.Zero); Native.keybd_event(0x5B, 0, 2, UIntPtr.Zero); return true;
            case "hideShell": Shell.Hide(); return true;
            case "restoreShell": Shell.Restore(); return true;
            case "attachDesktop": Wins.Attach(new IntPtr(L(a, "hwnd")), (int)L(a, "x"), (int)L(a, "y"), (int)L(a, "w"), (int)L(a, "h")); return true;
            case "fullscreen":
                {
                    HashSet<long> own = new HashSet<long>();
                    foreach (object o in (System.Collections.IEnumerable)a["own"]) own.Add(Convert.ToInt64(o));
                    return Wins.Fullscreen(own);
                }
            case "altTab": AltTab.Enabled = (bool)a["enabled"]; return true;
            default: throw new Exception("Bilinmeyen komut: " + cmd);
        }
    }

    [STAThread]
    static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        Console.InputEncoding = new UTF8Encoding(false);
        // Bağımsız bekçi: ana süreç ölürse (çökme dahil) klasik kabuğu geri getirir.
        if (args.Length >= 2 && args[0] == "--guard")
        {
            try { Process.GetProcessById(int.Parse(args[1])).WaitForExit(); } catch { }
            Thread.Sleep(800);
            if (Shell.HasState()) Shell.Restore();
            return 0;
        }
        if (args.Length >= 2 && args[0] == "--parent")
        {
            try { Process.Start(new ProcessStartInfo(Process.GetCurrentProcess().MainModule.FileName, "--guard " + args[1]) { CreateNoWindow = true, UseShellExecute = false }); } catch { }
        }
        AltTab.Start();
        Thread keep = new Thread(delegate () { while (true) { Thread.Sleep(2500); try { Shell.Reassert(); } catch { } } });
        keep.IsBackground = true; keep.Start();
        string line;
        while ((line = Console.In.ReadLine()) != null)
        {
            if (line.Length == 0) continue;
            Dictionary<string, object> resp = new Dictionary<string, object>();
            object id = null;
            try
            {
                Dictionary<string, object> req = js.Deserialize<Dictionary<string, object>>(line);
                id = req["id"]; resp["id"] = id;
                resp["data"] = Handle((string)req["cmd"], req); resp["ok"] = true;
            }
            catch (Exception e)
            {
                resp["id"] = id; resp["ok"] = false;
                Exception inner = e.InnerException ?? e;
                resp["error"] = inner.Message;
            }
            Write(resp);
        }
        // stdin kapandı: ana süreç bitti → kabuğu geri getir
        if (Shell.HasState()) Shell.Restore();
        return 0;
    }
}
