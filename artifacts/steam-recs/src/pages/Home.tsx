import { useState } from "react";
import { useSteam } from "@/components/SteamContext";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Search, Loader2, AlertCircle } from "lucide-react";

export default function Home() {
  const { setCurrentSteamId } = useSteam();
  const [input, setInput] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const steamId = input.trim();
    if (!steamId) return;

    setIsChecking(true);
    setError(null);

    try {
      const res = await fetch(`/api/steam/profile/${encodeURIComponent(steamId)}`);

      if (res.status === 404) {
        setError("Профиль Steam не найден. Проверьте правильность Steam ID.");
        return;
      }
      if (res.status === 400) {
        setError("Некорректный Steam ID. Убедитесь, что вы вводите 64-битный числовой идентификатор.");
        return;
      }
      if (!res.ok) {
        setError("Не удалось подключиться к Steam. Попробуйте позже.");
        return;
      }

      const profile = await res.json();
      if (!profile?.steamId) {
        setError("Профиль недоступен или является приватным.");
        return;
      }

      setCurrentSteamId(steamId);
    } catch {
      setError("Ошибка соединения. Проверьте подключение к интернету.");
    } finally {
      setIsChecking(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col items-center justify-center bg-[#1b2838] p-4 text-[#c7d5e0]">
      <div className="w-full max-w-md space-y-8">
        <div className="text-center space-y-2">
          <div className="flex justify-center mb-6">
            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="64" height="64" fill="currentColor" className="text-[#66c0f4]">
              <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm3-13.5V9h-1.5v2.5H15v1.5h-1.5V17h-1.5v-4H10.5V9h-1.5V6.5H12V5h1.5v1.5H15z"/>
            </svg>
          </div>
          <h1 className="text-3xl font-bold text-white tracking-tight">Рекомендации игр Steam</h1>
          <p className="text-[#8f98a0]">
            Введите ваш Steam ID, чтобы найти следующую любимую игру. Мы анализируем вашу библиотеку и подбираем игры, в которые вы действительно будете играть.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="relative">
          <Input
            value={input}
            onChange={(e) => { setInput(e.target.value); setError(null); }}
            placeholder="64-битный Steam ID (напр. 76561198...)"
            disabled={isChecking}
            className="w-full pl-10 py-6 text-lg bg-[#2a475e] border-[#1b2838] focus-visible:ring-[#66c0f4] text-white disabled:opacity-60"
          />
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8f98a0]" size={20} />
          <Button
            type="submit"
            disabled={isChecking || !input.trim()}
            className="absolute right-2 top-1/2 -translate-y-1/2 bg-[#66c0f4] hover:bg-[#66c0f4]/80 text-[#1b2838] font-bold disabled:opacity-60"
          >
            {isChecking ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              "Войти"
            )}
          </Button>
        </form>

        {error && (
          <div className="flex items-start gap-3 p-4 rounded-lg bg-red-900/30 border border-red-500/40 text-red-300 text-sm">
            <AlertCircle size={16} className="mt-0.5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {isChecking && (
          <div className="text-center text-sm text-[#66c0f4] flex items-center justify-center gap-2">
            <Loader2 size={14} className="animate-spin" />
            Проверяем профиль...
          </div>
        )}

        <div className="text-center text-sm text-[#8f98a0]">
          Убедитесь, что данные об играх в вашем профиле Steam открыты для всех (настройки приватности → Публичный).
        </div>
      </div>
    </div>
  );
}
