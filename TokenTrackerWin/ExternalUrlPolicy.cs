namespace TokenTrackerWin;

internal static class ExternalUrlPolicy
{
    // The Windows shell runs whatever a URL names (file://, a local .exe path,
    // any registered protocol), so only web URLs may leave the app.
    internal static bool IsAllowed(string? url) =>
        Uri.TryCreate(url, UriKind.Absolute, out var uri)
        && string.IsNullOrEmpty(uri.UserInfo)
        && (uri.Scheme == Uri.UriSchemeHttps
            || (uri.Scheme == Uri.UriSchemeHttp && uri.IsLoopback));
}
