// Gmail Manager Opener — opens links in a chosen Chrome/Edge profile. Developer: Mohammad Ghasemi
using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Win32;

static class Program
{
    const string Title = "Gmail Manager Opener";

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
            if (args.Length == 0) { Install(); return 0; }
            if (args[0] == "/uninstall") { Uninstall(); return 0; }
            Open(args[0]);
            return 0;
        }
        catch (Exception e) { Msg("خطا: " + e.Message, MessageBoxIcon.Error); return 1; }
    }

    static void Msg(string t, MessageBoxIcon icon)
    {
        MessageBox.Show(t, Title, MessageBoxButtons.OK, icon, MessageBoxDefaultButton.Button1, MessageBoxOptions.RtlReading | MessageBoxOptions.RightAlign);
    }

    static string Q(string url, string key)
    {
        int i = url.IndexOf('?');
        if (i < 0) return "";
        foreach (var part in url.Substring(i + 1).Split('&'))
        {
            var kv = part.Split(new[] { '=' }, 2);
            if (kv[0] == key) return Uri.UnescapeDataString((kv.Length > 1 ? kv[1] : "").Replace("+", "%20"));
        }
        return "";
    }

    static void Open(string url)
    {
        string b = Q(url, "b"), p = Q(url, "p"), u = Q(url, "u");
        if (!(u.StartsWith("http://", StringComparison.OrdinalIgnoreCase) || u.StartsWith("https://", StringComparison.OrdinalIgnoreCase)))
            throw new Exception("لینک نامعتبر است");
        bool edge = b == "edge";
        string dir = FindProfile(edge, p);
        if (dir == null) { string other = FindProfile(!edge, p); if (other != null) { dir = other; edge = !edge; } }
        string exe = BrowserExe(edge);
        string arg = (dir != null ? "--profile-directory=\"" + dir + "\" " : "") + "\"" + u.Replace("\"", "%22") + "\"";
        if (dir == null) Msg("پروفایلی با «" + p + "» در " + (edge ? "Edge" : "Chrome") + " پیدا نشد؛ لینک در پروفایل پیش‌فرض باز می‌شود.", MessageBoxIcon.Warning);
        Process.Start(new ProcessStartInfo(exe, arg) { UseShellExecute = false });
    }

    static string UserData(bool edge)
    {
        string l = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        return edge ? Path.Combine(l, @"Microsoft\Edge\User Data") : Path.Combine(l, @"Google\Chrome\User Data");
    }

    static Dictionary<string, object> Profiles(bool edge)
    {
        string f = Path.Combine(UserData(edge), "Local State");
        if (!File.Exists(f)) return null;
        string txt;
        using (var fs = new FileStream(f, FileMode.Open, FileAccess.Read, FileShare.ReadWrite))
        using (var sr = new StreamReader(fs, Encoding.UTF8)) txt = sr.ReadToEnd();
        var js = new JavaScriptSerializer { MaxJsonLength = int.MaxValue, RecursionLimit = 1000 };
        var root = js.Deserialize<Dictionary<string, object>>(txt);
        object prof, ic;
        if (!root.TryGetValue("profile", out prof)) return null;
        var pd = prof as Dictionary<string, object>;
        if (pd == null || !pd.TryGetValue("info_cache", out ic)) return null;
        return ic as Dictionary<string, object>;
    }

    static string S(Dictionary<string, object> d, string k) { object v; return d.TryGetValue(k, out v) && v != null ? v.ToString() : ""; }

    static string FindProfile(bool edge, string p)
    {
        if (string.IsNullOrEmpty(p)) return null;
        var c = Profiles(edge);
        if (c == null) return null;
        string byName = null;
        foreach (var kv in c)
        {
            var d = kv.Value as Dictionary<string, object>;
            if (d == null) continue;
            if (string.Equals(S(d, "user_name"), p, StringComparison.OrdinalIgnoreCase)) return kv.Key;
            if (string.Equals(S(d, "name"), p, StringComparison.OrdinalIgnoreCase) || string.Equals(kv.Key, p, StringComparison.OrdinalIgnoreCase) || string.Equals(S(d, "gaia_name"), p, StringComparison.OrdinalIgnoreCase))
                byName = kv.Key;
        }
        return byName;
    }

    static string BrowserExe(bool edge)
    {
        string n = edge ? "msedge.exe" : "chrome.exe";
        foreach (var hive in new[] { Registry.CurrentUser, Registry.LocalMachine })
        {
            using (var k = hive.OpenSubKey(@"SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + n))
            {
                if (k != null) { var v = k.GetValue("") as string; if (!string.IsNullOrEmpty(v) && File.Exists(v.Trim('"'))) return v.Trim('"'); }
            }
        }
        var c = edge
            ? new[] { @"%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe", @"%ProgramFiles%\Microsoft\Edge\Application\msedge.exe" }
            : new[] { @"%ProgramFiles%\Google\Chrome\Application\chrome.exe", @"%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe", @"%LocalAppData%\Google\Chrome\Application\chrome.exe" };
        foreach (var x in c) { var e = Environment.ExpandEnvironmentVariables(x); if (File.Exists(e)) return e; }
        return n;
    }

    static void Install()
    {
        string dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "GmailManagerOpener");
        Directory.CreateDirectory(dir);
        string target = Path.Combine(dir, "GmailManagerOpener.exe");
        string me = Process.GetCurrentProcess().MainModule.FileName;
        if (!string.Equals(Path.GetFullPath(me), Path.GetFullPath(target), StringComparison.OrdinalIgnoreCase)) File.Copy(me, target, true);
        using (var k = Registry.CurrentUser.CreateSubKey(@"Software\Classes\gmopen"))
        {
            k.SetValue("", "URL:Gmail Manager Opener");
            k.SetValue("URL Protocol", "");
            using (var ic = k.CreateSubKey("DefaultIcon")) ic.SetValue("", "\"" + target + "\",0");
            using (var cmd = k.CreateSubKey(@"shell\open\command")) cmd.SetValue("", "\"" + target + "\" \"%1\"");
        }
        var sb = new StringBuilder("نصب شد ✓\nاز این به بعد لینک‌های «مدیریت جیمیل‌ها» در پروفایل درست مرورگر باز می‌شوند.\n\nپروفایل‌های پیدا شده (همین ایمیل یا نام را در برنامه بنویس):\n");
        int count = 0;
        foreach (bool edge in new[] { false, true })
        {
            Dictionary<string, object> c = null;
            try { c = Profiles(edge); } catch { }
            if (c == null) continue;
            foreach (var kv in c)
            {
                var d = kv.Value as Dictionary<string, object>;
                if (d == null) continue;
                string un = S(d, "user_name"), nm = S(d, "name");
                sb.Append("• " + (edge ? "Edge" : "Chrome") + ": " + (un != "" ? un : "(بدون ایمیل)") + "  —  " + nm + "\n");
                count++;
            }
        }
        if (count == 0) sb.Append("(پروفایلی پیدا نشد)\n");
        sb.Append("\nبرای حذف: GmailManagerOpener.exe /uninstall\nتوسعه‌دهنده: محمد قاسمی");
        Msg(sb.ToString(), MessageBoxIcon.Information);
    }

    static void Uninstall()
    {
        Registry.CurrentUser.DeleteSubKeyTree(@"Software\Classes\gmopen", false);
        Msg("برنامه کمکی حذف شد.", MessageBoxIcon.Information);
    }
}
