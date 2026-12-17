using Xunit;

namespace TokenTrackerWin;

public sealed class ExternalUrlPolicyTests
{
    [Theory]
    [InlineData("https://github.com/login/oauth/authorize?client_id=x")]
    [InlineData("https://accounts.google.com/o/oauth2/v2/auth")]
    [InlineData("http://127.0.0.1:17680/auth/callback")]
    [InlineData("http://localhost:17680/")]
    public void AllowsWebUrls(string url) => Assert.True(ExternalUrlPolicy.IsAllowed(url));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("not a url")]
    [InlineData("file:///C:/Windows/System32/calc.exe")]
    [InlineData(@"C:\Windows\System32\calc.exe")]
    [InlineData(@"\\attacker\share\payload.exe")]
    [InlineData("ms-settings:privacy")]
    [InlineData("javascript:alert(1)")]
    [InlineData("http://example.com/")]
    [InlineData("https://user:pass@example.com/")]
    public void RejectsEverythingElse(string? url) => Assert.False(ExternalUrlPolicy.IsAllowed(url));
}
