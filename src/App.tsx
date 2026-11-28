import React from "react";
import { Home, ListMusic, Search, Settings } from "lucide-react";
import { AppProvider, useApp } from "./context/AppContext";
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
  const { route, navigate, toast, currentTrack } = useApp();

  const currentNav = (() => {
    if (route.name === "home") return "home";
    if (route.name === "search") return "search";
    if (route.name === "settings" || route.name === "about") return "settings";
    if (route.name === "library" || route.name === "liked" || route.name === "collection") {
      return "library";
    }
    return "";
  })();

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

      {/* Desktop Left Navigation Rail (no sticky top bar!) */}
      <aside className="hidden md:flex flex-col sticky top-0 h-dvh w-[84px] py-5 px-2 border-r border-[var(--dhun-border)] bg-[var(--dhun-glass-deep)] backdrop-blur-2xl z-20">
        <nav aria-label="Primary navigation" className="flex flex-col gap-2 flex-1">
          {[...navItems, { id: "settings", label: "Settings", icon: Settings, route: { name: "settings" } as const }].map(
            (item) => {
              const Icon = item.icon;
              const active = currentNav === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigate(item.route)}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-semibold transition-colors ${
                    active ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)] hover:text-[var(--dhun-text)]"
                  }`}
                >
                  <span
                    className={`grid place-items-center w-[56px] h-[30px] rounded-[16px] transition-all ${
                      active ? "dhun-nav-pill" : "hover:bg-[var(--dhun-overlay-hover)]"
                    }`}
                  >
                    <Icon className="w-[18px] h-[18px]" />
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            },
          )}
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
                onClick={() => navigate(item.route)}
                aria-current={active ? "page" : undefined}
                className={`flex flex-col items-center justify-center gap-1 flex-1 min-h-12 text-[11px] font-semibold transition-colors ${
                  active ? "text-[var(--dhun-accent)]" : "text-[var(--dhun-text-secondary)]"
                }`}
              >
                <span
                  className={`grid place-items-center w-[56px] h-[30px] rounded-[16px] transition-all ${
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
