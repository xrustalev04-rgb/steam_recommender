import { createContext, useContext, useState, type ReactNode } from "react";

interface SteamContextType {
  currentSteamId: string | null;
  setCurrentSteamId: (steamId: string | null) => void;
}

const SteamContext = createContext<SteamContextType | undefined>(undefined);

export function SteamProvider({ children }: { children: ReactNode }) {
  const [currentSteamId, setCurrentSteamIdState] = useState<string | null>(() => {
    return localStorage.getItem("steamId");
  });

  const setCurrentSteamId = (steamId: string | null) => {
    setCurrentSteamIdState(steamId);
    if (steamId) {
      localStorage.setItem("steamId", steamId);
    } else {
      localStorage.removeItem("steamId");
    }
  };

  return (
    <SteamContext.Provider value={{ currentSteamId, setCurrentSteamId }}>
      {children}
    </SteamContext.Provider>
  );
}

export function useSteam() {
  const context = useContext(SteamContext);
  if (context === undefined) {
    throw new Error("useSteam must be used within a SteamProvider");
  }
  return context;
}
