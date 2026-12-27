using System.Net.Http;
using System.Security.Cryptography;
#if WINDOWS
using Microsoft.Web.WebView2.Core;
#endif

namespace TokenTrackerWin;

/// <summary>
/// Per-launch access key for the embedded local server. The server rejects
/// every API call and dashboard page without it, so other local programs that
/// can reach 127.0.0.1 cannot read usage data or call the API. The key is
/// handed to the server through its environment, sent by the app's HTTP
/// clients as a header, and given to each WebView as an HttpOnly cookie.
/// </summary>
internal static class LocalAuth
{
    public const string EnvironmentVariable = "TOKENTRACKER_LOCAL_AUTH_TOKEN";
    public const string HeaderName = "x-tokentracker-local-auth";
    public const string CookieName = "tokentracker_local_auth";

    public static readonly string Token =
        Convert.ToHexString(RandomNumberGenerator.GetBytes(32)).ToLowerInvariant();

    /// <summary>
    /// Loopback client for the local server. Never uses a system or env proxy
    /// (see ServerManager.Http) and always carries the access key.
    /// </summary>
    public static HttpClient CreateLoopbackClient(TimeSpan timeout)
    {
        var client = new HttpClient(new HttpClientHandler { UseProxy = false }) { Timeout = timeout };
        client.DefaultRequestHeaders.Add(HeaderName, Token);
        return client;
    }

#if WINDOWS // The test project links this file without WebView2.
    /// <summary>Set the access cookie before navigating a WebView to the local server.</summary>
    public static void ApplyCookie(CoreWebView2 core, string baseUrl)
    {
        if (!Uri.TryCreate(baseUrl, UriKind.Absolute, out var uri)) return;
        var cookie = core.CookieManager.CreateCookie(CookieName, Token, uri.Host, "/");
        cookie.IsHttpOnly = true;
        cookie.SameSite = CoreWebView2CookieSameSiteKind.Lax;
        core.CookieManager.AddOrUpdateCookie(cookie);
    }
#endif
}
