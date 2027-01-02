import React from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowUpRight, Download, RefreshCw, Sparkles } from "lucide-react";
import { useNativeSettings } from "../../hooks/use-native-settings.js";
import { useLocale } from "../../hooks/useLocale.js";
import { WhatsNewModal } from "../../ui/components";
import { RELEASES_LIST_URL, STATUSPAGE_URL } from "../../lib/config";
import { copy } from "../../lib/copy";
import { cn } from "../../lib/cn";
import { isNativeWindowsApp } from "../../lib/native-bridge.js";
import {
  fetchWhatsNew,
  normalizeVersion,
  relocalizeWhatsNewEntries,
  selectBundledUpTo,
} from "../../lib/whats-new.js";
import { SectionCard, SettingsRow, ToggleSwitch } from "./Controls.jsx";
import { Button } from "../../ui/components/Button.jsx";

function useRecentUpdatesModal(currentVersion) {
  const { resolvedLocale } = useLocale();
  const [open, setOpen] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [entries, setEntries] = React.useState(() =>
    selectBundledUpTo(currentVersion, resolvedLocale),
  );
  const [releasesUrl, setReleasesUrl] = React.useState(RELEASES_LIST_URL);
  const [fetchError, setFetchError] = React.useState(false);
  const loadedRef = React.useRef(false);
  const requestSeqRef = React.useRef(0);

  const load = React.useCallback(
    async ({ refresh = false } = {}) => {
      const seq = requestSeqRef.current + 1;
      requestSeqRef.current = seq;
      const bundledNow = selectBundledUpTo(currentVersion, resolvedLocale);
      if (bundledNow.length === 0 || refresh) {
        setLoading(true);
      }
      setFetchError(false);
      try {
        const data = await fetchWhatsNew({
          mode: "all",
          currentVersion,
          locale: resolvedLocale,
          refresh,
        });
        if (seq !== requestSeqRef.current) return;
        setEntries(data.entries);
        setReleasesUrl(data.releasesUrl || RELEASES_LIST_URL);
        setFetchError(Boolean(data.fetchError));
        if (!data.fetchError && !data.remoteIncomplete) {
          loadedRef.current = true;
        }
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [currentVersion, resolvedLocale],
  );

  const openModal = React.useCallback(() => {
    const bundledNow = selectBundledUpTo(currentVersion, resolvedLocale);
    if (!loadedRef.current && bundledNow.length > 0) {
      setEntries(bundledNow);
    }
    setOpen(true);
    if (!loadedRef.current) {
      void load({ refresh: false });
    }
  }, [currentVersion, resolvedLocale, load]);

  const closeModal = React.useCallback(() => setOpen(false), []);
  const retry = React.useCallback(() => {
    void load({ refresh: true });
  }, [load]);

  const localizedEntries = React.useMemo(
    () => relocalizeWhatsNewEntries(entries, resolvedLocale),
    [entries, resolvedLocale],
  );

  return {
    open,
    loading,
    entries: localizedEntries,
    releasesUrl,
    fetchError,
    openModal,
    closeModal,
    retry,
  };
}

export function MenuBarSection() {
  const { available, settings, setSetting, runAction } = useNativeSettings();
  const resolvedVersion = normalizeVersion(
    settings?.version || import.meta.env.VITE_APP_VERSION || "",
  );
  const recentUpdates = useRecentUpdatesModal(resolvedVersion);
  if (!available) return null;
  const isWindows = isNativeWindowsApp();

  // showStats + animatedIcon live on the Widgets page (Menu Bar section) where
  // they sit next to the live preview. This section keeps only the system-level
  // toggles + actions that don't have a visual analogue.
  const launchAtLogin = Boolean(settings?.launchAtLogin);
  const launchSilently = Boolean(settings?.launchSilently);
  const quitOnClose = settings?.quitOnClose === true;
  const toastOnReset = settings?.toastOnReset !== false;
  const confettiOnReset = settings?.confettiOnReset !== false;
  const launchAtLoginSupported = settings?.launchAtLoginSupported !== false;
  const launchSilentlySupported = settings?.launchSilentlySupported !== false;
  const updatesSupported = settings?.updatesSupported !== false;
  const autoUpdateEnabled = settings?.autoUpdateEnabled !== false;
  const openAfterUpdate = Boolean(settings?.openAfterUpdate);
  const openAfterUpdateSupported = settings?.openAfterUpdateSupported === true;
  const updateStatus = settings?.updateStatus || null;
  const updateBusy = Boolean(settings?.updateBusy);
  const isSyncing = Boolean(settings?.isSyncing);

  return (
    <SectionCard title={copy("settings.section.menubar")}>
      {!isWindows ? (
        <>
          <SettingsRow
            label={copy("settings.menubar.appearance")}
            hint={copy("settings.menubar.appearanceHint")}
            control={
              <Button
                as={Link}
                to="/widgets"
                variant="secondary"
                size="sm"
                className="gap-1.5 no-underline"
              >
                <span>{copy("settings.menubar.appearanceLink")}</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden />
              </Button>
            }
          />
          <SettingsRow
            label={copy("settings.menubar.toastOnReset")}
            hint={copy("settings.menubar.toastOnResetHint")}
            control={
              <ToggleSwitch
                checked={toastOnReset}
                onChange={() => setSetting("toastOnReset", !toastOnReset)}
                ariaLabel={copy("settings.menubar.toastOnReset")}
              />
            }
          />
          <SettingsRow
            label={copy("settings.menubar.confettiOnReset")}
            hint={copy("settings.menubar.confettiOnResetHint")}
            control={
              <ToggleSwitch
                checked={confettiOnReset}
                onChange={() => setSetting("confettiOnReset", !confettiOnReset)}
                ariaLabel={copy("settings.menubar.confettiOnReset")}
              />
            }
          />
        </>
      ) : null}
      {launchAtLoginSupported ? (
        <SettingsRow
          label={copy("settings.menubar.launchAtLogin")}
          hint={copy("settings.menubar.launchAtLoginHint")}
          control={
            <ToggleSwitch
              checked={launchAtLogin}
              onChange={() => setSetting("launchAtLogin", !launchAtLogin)}
              ariaLabel={copy("settings.menubar.launchAtLogin")}
            />
          }
        />
      ) : null}
      {/* Outside the launchAtLoginSupported gate: Windows pushes that flag false
          but supports Silent Start natively, so this row must render there too. */}
      {launchSilentlySupported ? (
        <SettingsRow
          label={copy("settings.menubar.silentStart")}
          hint={copy("settings.menubar.silentStartHint")}
          control={
            <ToggleSwitch
              checked={launchSilently}
              onChange={() => setSetting("launchSilently", !launchSilently)}
              ariaLabel={copy("settings.menubar.silentStart")}
            />
          }
        />
      ) : null}
      {isWindows && settings?.quitOnCloseSupported === true ? (
        <SettingsRow
          label={copy("settings.menubar.quitOnClose")}
          hint={copy("settings.menubar.quitOnCloseHint")}
          control={
            <ToggleSwitch
              checked={quitOnClose}
              onChange={() => setSetting("quitOnClose", !quitOnClose)}
              ariaLabel={copy("settings.menubar.quitOnClose")}
            />
          }
        />
      ) : null}
      <SettingsRow
        label={copy("settings.menubar.syncNow")}
        hint={copy("settings.menubar.syncNowHint")}
        control={
          <Button
            variant="secondary"
            size="sm"
            onClick={() => runAction("syncNow")}
            disabled={isSyncing}
            className="gap-1.5"
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isSyncing && "animate-spin")} aria-hidden />
            <span>{isSyncing ? copy("settings.menubar.syncing") : copy("settings.menubar.syncNow")}</span>
          </Button>
        }
      />
      {updatesSupported ? (
        <SettingsRow
          label={copy("settings.menubar.autoUpdate")}
          hint={
            isWindows
              ? copy("settings.menubar.autoUpdateHintWindows")
              : copy("settings.menubar.autoUpdateHint")
          }
          control={
            <ToggleSwitch
              checked={autoUpdateEnabled}
              onChange={() => setSetting("autoUpdateEnabled", !autoUpdateEnabled)}
              ariaLabel={copy("settings.menubar.autoUpdate")}
            />
          }
        />
      ) : null}
      {openAfterUpdateSupported ? (
        <SettingsRow
          label={copy("settings.menubar.openAfterUpdate")}
          hint={copy("settings.menubar.openAfterUpdateHint")}
          control={
            <ToggleSwitch
              checked={openAfterUpdate}
              onChange={() => setSetting("openAfterUpdate", !openAfterUpdate)}
              ariaLabel={copy("settings.menubar.openAfterUpdate")}
            />
          }
        />
      ) : null}
      {updatesSupported ? (
        <SettingsRow
          label={copy("settings.menubar.updates")}
          hint={updateStatus || undefined}
          control={
            <Button
              variant="secondary"
              size="sm"
              onClick={() => runAction("checkForUpdates")}
              disabled={updateBusy}
              className="gap-1.5"
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              <span>{copy("settings.menubar.checkUpdates")}</span>
            </Button>
          }
        />
      ) : null}
      <SettingsRow
        label={copy("settings.menubar.releaseNotes")}
        hint={copy("settings.menubar.releaseNotesHint")}
        control={
          <Button
            variant="secondary"
            size="sm"
            onClick={recentUpdates.openModal}
            className="gap-1.5"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden />
            <span>{copy("settings.menubar.recentUpdates")}</span>
          </Button>
        }
      />
      <WhatsNewModal
        open={recentUpdates.open}
        onClose={recentUpdates.closeModal}
        entries={recentUpdates.entries}
        currentVersion={resolvedVersion}
        releasesUrl={recentUpdates.releasesUrl}
        loading={recentUpdates.loading}
        fetchError={recentUpdates.fetchError}
        onRetry={recentUpdates.retry}
      />
    </SectionCard>
  );
}

export function NativeAppFooter() {
  const { available, settings, runAction } = useNativeSettings();
  const showNativeInfo = available && settings?.version;
  const nativePlatform = settings?.platform || "macos";
  const currentVersion = import.meta.env.VITE_APP_VERSION || "0.64.2";
  const resolvedVersion = normalizeVersion(
    (showNativeInfo ? settings.version : currentVersion) || currentVersion,
  );
  const recentUpdates = useRecentUpdatesModal(resolvedVersion);

  return (
    <div className="mt-6 flex flex-col items-center justify-center gap-4 text-xs text-oai-gray-500 dark:text-oai-gray-400">
      <div className="flex flex-wrap items-center justify-center gap-2">
        {showNativeInfo ? (
          <>
            <span>
              {nativePlatform === "windows"
                ? copy("settings.menubar.updates.footerCore", { version: settings.version })
                : copy("settings.menubar.updates.footerCombined", {
                    barVersion: settings.version,
                    coreVersion: currentVersion,
                  })}
            </span>
            <span aria-hidden>·</span>
            <button
              type="button"
              onClick={() => runAction("openAbout")}
              className="underline-offset-2 transition-colors hover:text-oai-gray-700 hover:underline dark:hover:text-oai-gray-300"
            >
              GitHub
            </button>
            <span aria-hidden>·</span>
            <button
              type="button"
              onClick={recentUpdates.openModal}
              className="underline-offset-2 transition-colors hover:text-oai-gray-700 hover:underline dark:hover:text-oai-gray-300"
            >
              {copy("settings.menubar.recentUpdates")}
            </button>
            <span aria-hidden>·</span>
          </>
        ) : (
          <>
            <span>{copy("settings.menubar.updates.footerCore", { version: currentVersion })}</span>
            <span aria-hidden>·</span>
            <button
              type="button"
              onClick={recentUpdates.openModal}
              className="underline-offset-2 transition-colors hover:text-oai-gray-700 hover:underline dark:hover:text-oai-gray-300"
            >
              {copy("settings.menubar.recentUpdates")}
            </button>
            <span aria-hidden>·</span>
          </>
        )}
        <a
          href={STATUSPAGE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 underline-offset-2 transition-colors hover:text-oai-gray-700 hover:underline dark:hover:text-oai-gray-300"
        >
          <Activity className="h-3.5 w-3.5" aria-hidden />
          {copy("settings.footer.statusPage")}
        </a>
      </div>

      <WhatsNewModal
        open={recentUpdates.open}
        onClose={recentUpdates.closeModal}
        entries={recentUpdates.entries}
        currentVersion={resolvedVersion}
        releasesUrl={recentUpdates.releasesUrl}
        loading={recentUpdates.loading}
        fetchError={recentUpdates.fetchError}
        onRetry={recentUpdates.retry}
      />
    </div>
  );
}
