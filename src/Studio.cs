using System;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal static class Program
{
    [STAThread]
    private static void Main()
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new StudioWindow());
    }
}

internal sealed class StudioWindow : Form
{
    private readonly WebView2 view = new WebView2();

    public StudioWindow()
    {
        Text = "Uzuki Profile Studio";
        Icon = System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Width = 1280;
        Height = 900;
        MinimumSize = new System.Drawing.Size(720, 560);
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = System.Drawing.Color.FromArgb(19, 19, 21);
        view.Dock = DockStyle.Fill;
        Controls.Add(view);
        Shown += InitializeStudio;
    }

    private async void InitializeStudio(object sender, EventArgs args)
    {
        try
        {
            string dataDir = Path.Combine(
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "UzukiProfileStudio", "WebView2");
            var environment = await CoreWebView2Environment.CreateAsync(null, dataDir);
            await view.EnsureCoreWebView2Async(environment);
            view.CoreWebView2.DownloadStarting += SaveDownload;
            view.Source = new Uri(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "index.html"));
        }
        catch (Exception error)
        {
            MessageBox.Show(this, "Profile Studio could not start. Install or update Microsoft Edge WebView2 Runtime and reopen the app.\n\n" + error.Message,
                "Uzuki Profile Studio", MessageBoxButtons.OK, MessageBoxIcon.Error);
            Close();
        }
    }

    private void SaveDownload(object sender, CoreWebView2DownloadStartingEventArgs args)
    {
        using (var dialog = new SaveFileDialog())
        {
            dialog.Filter = "PNG image (*.png)|*.png|GIF image (*.gif)|*.gif|MP4 video (*.mp4)|*.mp4|All files (*.*)|*.*";
            string extension = Path.GetExtension(args.ResultFilePath).ToLowerInvariant();
            dialog.FilterIndex = extension == ".gif" ? 2 : extension == ".mp4" ? 3 : 1;
            dialog.FileName = Path.GetFileName(args.ResultFilePath);
            dialog.Title = "Save export";
            args.Handled = true;
            if (dialog.ShowDialog(this) == DialogResult.OK)
                args.ResultFilePath = dialog.FileName;
            else
                args.Cancel = true;
        }
    }
}
