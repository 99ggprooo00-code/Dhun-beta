import React, { useEffect } from "react";
import { Home, ListMusic, Search, Settings } from "lucide-react";
import { AppProvider, useApp } from "./context/AppContext";
import { triggerLightHaptic } from "./utils/haptics";
import { HomeScreen } from "./screens/HomeScreen";
import { SearchScreen } from "./screens/SearchScreen";
import { LibraryScreen } from "./screens/LibraryScreen";
import {
  AlbumScreen,
  ArtistScreen,
  CollectionScreen,
  LikedSongsScreen,
  PlaylistScreen,
} from "./screens/BrowseScreens";
import { SettingsScreen } from "./screens/SettingsScreen";
import { AboutScreen } from "./screens/AboutScreen";
import { NowPlayingBackdrop } from "./components/NowPlayingBackdrop";
import { MiniPlayer } from "./components/MiniPlayer";
import { FullPlayer } from "./components/FullPlayer";
import { GlobalModals } from "./components/Modals";

const AppShell: React.FC = () => {
  const {
    route,
    navigate,
    toast,
    currentTrack,
    currentTime,
    library,
    isPlayerExpanded,
    setPlayerExpanded,
    queueSheetOpen,
    setQueueSheetOpen,
    togglePlayPause,
    seekTo,
    nextTrack,
    prevTrack,
    toggleShuffle,
    cycleRepeat,
    toggleMute,
    setVolume,
    confirmDialog,
    closeConfirm,
    playlistFormMode,
    closePlaylistFormModal,
    addToPlaylistSong,
    closeAddToPlaylist,
    trackMenuSong,
    closeTrackMenu,
    equalizerModalOpen,
    setEqualizerModalOpen,
    shortcutsOpen,
    setShortcutsOpen,
  } = useApp();

  // Global keyboard shortcuts captured in src/App.tsx
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const inEditable = Boolean(
        target &&
          (target.tagName === "INPUT" ||
            target.tagName === "TEXTAREA" ||
            target.tagName === "SELECT" ||
            target.isContentEditable),
      );

      if (e.key === "Escape") {
        if (confirmDialog) {
          closeConfirm();
          return;
        }
        if (playlistFormMode) {
          closePlaylistFormModal();
          return;
        }
        if (addToPlaylistSong) {
          closeAddToPlaylist();
          return;
        }
        if (trackMenuSong) {
          closeTrackMenu();
          return;
        }
        if (equalizerModalOpen) {
          setEqualizerModalOpen(false);
          return;
        }
        if (shortcutsOpen) {
          setShortcutsOpen(false);
          return;
        }
        if (queueSheetOpen) {
          setQueueSheetOpen(false);
          return;
        }
        if (isPlayerExpanded) {
          setPlayerExpanded(false);
          return;
        }
      }

      if (inEditable) return;

      const interactiveFocus = Boolean(
        target &&
          (target.tagName === "BUTTON" ||
            target.tagName === "A" ||
            ["button", "slider", "switch", "tab", "menuitem"].includes(
              target.getAttribute("role") || "",
            )),
      );

      switch (e.key) {
        case " ":
          if (interactiveFocus) return;
          if (currentTrack) {
            e.preventDefault();
            togglePlayPause();
          }
          break;
        case "k":
        case "K":
          if (currentTrack) {
            e.preventDefault();
            togglePlayPause();
          }
          break;
        case "ArrowLeft":
        case "j":
        case "J":
          if (e.key === "ArrowLeft" && target?.getAttribute("role") === "slider") return;
          if (currentTrack) {
            e.preventDefault();
            seekTo(currentTime - 10);
          }
          break;
        case "ArrowRight":
        case "l":
        case "L":
          if (e.key === "ArrowRight" && target?.getAttribute("role") === "slider") return;
          if (currentTrack) {
            e.preventDefault();
            seekTo(currentTime + 10);
          }
          break;
        case "ArrowUp":
          if (target?.getAttribute("role") === "slider") return;
          if (currentTrack) {
            e.preventDefault();
            setVolume(library.settings.volume + 0.05);
          }
          break;
        case "ArrowDown":
          if (target?.getAttribute("role") === "slider") return;
          if (currentTrack) {
            e.preventDefault();
            setVolume(library.settings.volume - 0.05);
          }
          break;
        case "n":
        case "N":
          if (currentTrack) nextTrack();
          break;
        case "p":
        case "P":
          if (currentTrack) prevTrack();
          break;
        case "s":
        case "S":
          toggleShuffle();
          break;
        case "r":
        case "R":
          cycleRepeat();
          break;
        case "m":
        case "M":
          toggleMute();
          break;
        case "f":
        case "F":
          if (currentTrack) setPlayerExpanded(!isPlayerExpanded);
          break;
        case "q":
        case "Q":
          if (currentTrack) {
            if (!isPlayerExpanded) {
              setPlayerExpanded(true);
              setQueueSheetOpen(true);
            } else {
              setQueueSheetOpen((v) => !v);
            }
          }
          break;
        case "/":
          e.preventDefault();
          if (e.shiftKey) {
            setShortcutsOpen(!shortcutsOpen);
          } else {
            navigate({ name: "search" });
          }
          break;
        case "?":
          e.preventDefault();
          setShortcutsOpen(!shortcutsOpen);
          break;
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    addToPlaylistSong,
    closeAddToPlaylist,
    closeConfirm,
    closePlaylistFormModal,
    closeTrackMenu,
    confirmDialog,
    currentTime,
    currentTrack,
    cycleRepeat,
    equalizerModalOpen,
    isPlayerExpanded,
    library.settings.volume,
    navigate,
    nextTrack,
    playlistFormMode,
    prevTrack,
    queueSheetOpen,
    seekTo,
    setEqualizerModalOpen,
    setPlayerExpanded,
    setQueueSheetOpen,
    setShortcutsOpen,
    setVolume,
    shortcutsOpen,
    toggleMute,
    togglePlayPause,
    toggleShuffle,
    trackMenuSong,
  ]);

  const currentNav = (() => {
    if (route.name === "home") return "home";
    if (route.name === "search") return "search";
    if (route.name === "settings" || route.name === "about") return "settings";
    if (route.name === "library" || route.name === "liked" || route.name === "collection") {
      return "library";
    }
    return "";
  })();

  const handleNavClick = (target: Parameters<typeof navigate>[0]) => {
    triggerLightHaptic(10);
    if (isPlayerExpanded) setPlayerExpanded(false);
    navigate(target);
  };

  const renderScreen = () => {
    switch (route.name) {
      case "home":
        return <HomeScreen />;
      case "search":
        return <SearchScreen />;
      case "library":
        return <LibraryScreen />;
      case "liked":
        return <LikedSongsScreen />;
      case "collection":
        return <CollectionScreen id={route.id} />;
      case "album":
        return <AlbumScreen id={route.id} />;
      case "artist":
        return <ArtistScreen id={route.id} />;
      case "playlist":
        return <PlaylistScreen id={route.id} />;
      case "settings":
        return <SettingsScreen />;
      case "about":
        return <AboutScreen docId={route.docId} />;
    }
  };

  const navItems = [
    { id: "home", label: "Home", icon: Home, route: { name: "home" } as const },
    { id: "search", label: "Search", icon: Search, route: { name: "search" } as const },
    { id: "library", label: "Library", icon: ListMusic, route: { name: "library", tab: "playlists" } as const },
  ];

  return (
    <div className="relative min-h-dvh flex flex-col md:grid md:grid-cols-[84px_minmax(0,1fr)]">
      {/* App-wide blurred current-track artwork backdrop */}
      <NowPlayingBackdrop />

      {/* Skip link */}
      <a
        href="#dhun-main"
        className="fixed top-2 left-2 z-50 -translate-y-40 focus:translate-y-0 px-4 py-2 rounded-full bg-[var(--dhun-accent)] text-[var(--dhun-on-accent)] text-xs font-semibold transition-transform"
      >
        Skip to content
      </a>

      {/* Desktop Left Navigation Rail (Home / Search / Library at top, Settings pinned at bottom) */}
      <aside className="hidden md:flex flex-col sticky top-0 h-dvh w-[84px] py-4 px-2 border-r border-[var(--dhun-border)] bg-[var(--dhun-glass-deep)] backdrop-blur-2xl z-30">
        <nav aria-label="Primary navigation" className="flex flex-col gap-1.5 flex-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.route)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition-colors ${
                  active ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
                }`}
              >
                <span
                  className={`grid place-items-center w-[54px] h-[30px] rounded-full transition-all ${
                    active ? "dhun-nav-pill" : "hover:bg-[var(--dhun-overlay-hover)]"
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}

          <div className="mt-auto pt-2">
            <button
              type="button"
              onClick={() => handleNavClick({ name: "settings" })}
              aria-current={currentNav === "settings" ? "page" : undefined}
              className={`w-full flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition-colors ${
                currentNav === "settings"
                  ? "text-[var(--dhun-accent)]"
                  : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
              }`}
            >
              <span
                className={`grid place-items-center w-[54px] h-[30px] rounded-full transition-all ${
                  currentNav === "settings" ? "dhun-nav-pill" : "hover:bg-[var(--dhun-overlay-hover)]"
                }`}
              >
                <Settings className="w-[18px] h-[18px]" />
              </span>
              <span>Settings</span>
            </button>
          </div>
        </nav>
      </aside>

      {/* Main Content */}
      <main
        id="dhun-main"
        className={`flex-1 w-full min-w-0 max-w-[var(--dhun-pane-master-max)] mx-auto px-5 md:px-8 pt-6 ${
          currentTrack ? "pb-44 md:pb-28" : "pb-28 md:pb-12"
        }`}
      >
        {renderScreen()}
      </main>

      {/* Mobile Bottom GlassDock: embedded MiniPlayer + hairline + 3-tab Bottom Nav */}
      <div
        className={`fixed inset-x-0 bottom-0 z-30 md:hidden dhun-glass-dock ${
          currentTrack ? "rounded-t-[26px]" : ""
        }`}
      >
        {currentTrack && (
          <>
            <MiniPlayer mode="docked" />
            <div className="h-[1px] w-full bg-[var(--dhun-glass-edge)]" />
          </>
        )}

        <nav
          aria-label="Bottom navigation"
          className="flex justify-around items-center h-[68px] px-2 pb-[env(safe-area-inset-bottom,0px)]"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavClick(item.route)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 flex-1 min-h-12 text-[11px] font-semibold transition-colors ${
                  active ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)]"
                }`}
              >
                <span
                  className={`grid place-items-center w-[56px] h-[30px] rounded-full transition-all ${
                    active ? "dhun-nav-pill" : ""
                  }`}
                >
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Desktop Floating MiniPlayer */}
      <MiniPlayer mode="floating" />

      {/* Full-Screen Player */}
      <FullPlayer />

      {/* Modals & Sheets */}
      <GlobalModals />

      {/* Toast Notification */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className={`fixed inset-x-4 z-50 flex justify-center pointer-events-none ${
            currentTrack ? "bottom-[156px] md:bottom-24" : "bottom-[84px] md:bottom-8"
          }`}
        >
          <div
            className={`dhun-glass-dialog px-4 py-2 rounded-full text-xs font-semibold shadow-2xl ${
              toast.tone === "warn" ? "border-[var(--dhun-warning)]" : ""
            }`}
          >
            {toast.text}
          </div>
        </div>
      )}
    </div>
  );
};

export const App: React.FC = () => (
  <AppProvider>
    <AppShell />
  </AppProvider>
);

export default App;
