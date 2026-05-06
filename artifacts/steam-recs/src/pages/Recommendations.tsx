import { useState, useMemo, useEffect, useRef } from "react";
import { useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetRecommendations,
  useGetFavorites,
  useAddFavorite,
  useRemoveFavorite,
  useGetAvailableGenres,
  useImportLibrary,
  getGetFavoritesQueryKey,
  getGetRecommendationsQueryKey,
  getGetLibraryStatsQueryKey,
  getGetLibraryQueryKey,
} from "@workspace/api-client-react";
import { GameCard } from "@/components/GameCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Filter, SlidersHorizontal, Tag, Layers, X, Search, Loader2, RefreshCw } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";

export default function Recommendations() {
  const params = useParams<{ steamId: string }>();
  const steamId = params.steamId!;
  const queryClient = useQueryClient();

  const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [genreSearch, setGenreSearch] = useState("");
  const [tagSearch, setTagSearch] = useState("");

  // Флаг: авто-импорт уже запущен в этой сессии
  const autoImportTriggered = useRef(false);

  const { data: filtersData } = useGetAvailableGenres();

  const genresQuery = selectedGenres.length > 0 ? selectedGenres.join(",") : undefined;
  const tagsQuery = selectedTags.length > 0 ? selectedTags.join(",") : undefined;

  const { data: recommendationsData, isLoading: recsLoading } = useGetRecommendations(
    steamId,
    { genres: genresQuery, tags: tagsQuery, limit: 24 },
    {
      query: {
        enabled: !!steamId,
        queryKey: getGetRecommendationsQueryKey(steamId, {
          genres: genresQuery,
          tags: tagsQuery,
          limit: 24,
        }),
      },
    }
  );

  const importLibrary = useImportLibrary({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetRecommendationsQueryKey(steamId) });
        queryClient.invalidateQueries({ queryKey: getGetLibraryStatsQueryKey(steamId) });
        queryClient.invalidateQueries({ queryKey: getGetLibraryQueryKey(steamId) });
        queryClient.invalidateQueries({ queryKey: getGetFavoritesQueryKey({ steamId }) });
      },
    },
  });

  // Авто-импорт: запускается один раз, если запрос вернул 0 рекомендаций
  useEffect(() => {
    if (
      !recsLoading &&
      recommendationsData !== undefined &&
      recommendationsData.recommendations.length === 0 &&
      !autoImportTriggered.current &&
      !importLibrary.isPending
    ) {
      autoImportTriggered.current = true;
      importLibrary.mutate({ steamId });
    }
  }, [recsLoading, recommendationsData, steamId]);

  const { data: favorites } = useGetFavorites(
    { steamId },
    { query: { enabled: !!steamId, queryKey: getGetFavoritesQueryKey({ steamId }) } }
  );

  const addFavorite = useAddFavorite({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetFavoritesQueryKey({ steamId }) }),
    },
  });

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => queryClient.invalidateQueries({ queryKey: getGetFavoritesQueryKey({ steamId }) }),
    },
  });

  const toggleGenre = (genre: string) =>
    setSelectedGenres(prev =>
      prev.includes(genre) ? prev.filter(g => g !== genre) : [...prev, genre]
    );

  const toggleTag = (tag: string) =>
    setSelectedTags(prev =>
      prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag]
    );

  const clearAll = () => {
    setSelectedGenres([]);
    setSelectedTags([]);
  };

  const filteredGenres = useMemo(() => {
    const all = filtersData?.genres ?? [];
    if (!genreSearch.trim()) return all;
    const q = genreSearch.toLowerCase();
    return all.filter(g => g.toLowerCase().includes(q));
  }, [filtersData?.genres, genreSearch]);

  const filteredTags = useMemo(() => {
    const all = filtersData?.tags ?? [];
    if (!tagSearch.trim()) return all;
    const q = tagSearch.toLowerCase();
    return all.filter(t => t.toLowerCase().includes(q));
  }, [filtersData?.tags, tagSearch]);

  const favoriteGameIds = new Set(favorites?.map(f => f.gameId) ?? []);
  const activeFilters = selectedGenres.length + selectedTags.length;

  // Состояние загрузки: либо первичный запрос, либо авто-импорт
  const isImporting = importLibrary.isPending;
  const isLoading = recsLoading || isImporting;

  const handleToggleFavorite = (game: any) => {
    const isFav = favoriteGameIds.has(game.appId);
    if (isFav) {
      removeFavorite.mutate({ gameId: game.appId, data: { steamId } });
    } else {
      addFavorite.mutate({
        gameId: game.appId,
        data: {
          steamId,
          gameName: game.name,
          headerImageUrl: game.headerImageUrl,
          genres: game.genres,
        },
      });
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-8 min-h-[calc(100vh-4rem)]">
      {/* Панель фильтров */}
      <div className="w-full lg:w-64 flex-shrink-0 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold flex items-center gap-2">
            <Filter size={18} className="text-primary" />
            Фильтры
            {activeFilters > 0 && (
              <Badge variant="secondary" className="ml-1 text-xs">
                {activeFilters}
              </Badge>
            )}
          </h2>
          {activeFilters > 0 && (
            <Button variant="ghost" size="sm" onClick={clearAll} className="text-muted-foreground h-7 px-2 text-xs">
              <X size={12} className="mr-1" /> Сбросить
            </Button>
          )}
        </div>

        <div className="bg-card border border-card-border rounded-lg p-4 space-y-5">
          {/* Жанры */}
          <div>
            <h3 className="font-semibold mb-3 text-sm text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Layers size={13} /> Жанры
            </h3>
            <div className="relative mb-2">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={genreSearch}
                onChange={e => setGenreSearch(e.target.value)}
                placeholder="Поиск жанра..."
                className="pl-8 h-8 text-xs bg-background/50 border-border"
              />
            </div>
            <ScrollArea className="h-[200px] pr-3">
              <div className="space-y-2.5">
                {filteredGenres.map(genre => (
                  <div key={genre} className="flex items-center space-x-2">
                    <Checkbox
                      id={`genre-${genre}`}
                      checked={selectedGenres.includes(genre)}
                      onCheckedChange={() => toggleGenre(genre)}
                    />
                    <label
                      htmlFor={`genre-${genre}`}
                      className="text-sm leading-none cursor-pointer select-none flex-1"
                    >
                      {genre}
                    </label>
                  </div>
                ))}
                {!filtersData && (
                  <div className="space-y-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-4 w-full" />
                    ))}
                  </div>
                )}
                {filtersData && filteredGenres.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">Жанры не найдены</p>
                )}
              </div>
            </ScrollArea>
          </div>

          {/* Теги */}
          <div className="border-t border-border pt-4">
            <h3 className="font-semibold mb-3 text-sm text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
              <Tag size={13} /> Теги
            </h3>
            <div className="relative mb-2">
              <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={tagSearch}
                onChange={e => setTagSearch(e.target.value)}
                placeholder="Поиск тега..."
                className="pl-8 h-8 text-xs bg-background/50 border-border"
              />
            </div>
            <ScrollArea className="h-[200px] pr-3">
              <div className="space-y-2.5">
                {filteredTags.map(tag => (
                  <div key={tag} className="flex items-center space-x-2">
                    <Checkbox
                      id={`tag-${tag}`}
                      checked={selectedTags.includes(tag)}
                      onCheckedChange={() => toggleTag(tag)}
                    />
                    <label
                      htmlFor={`tag-${tag}`}
                      className="text-sm leading-none cursor-pointer select-none flex-1"
                    >
                      {tag}
                    </label>
                  </div>
                ))}
                {!filtersData && (
                  <div className="space-y-2">
                    {Array.from({ length: 6 }).map((_, i) => (
                      <Skeleton key={i} className="h-4 w-full" />
                    ))}
                  </div>
                )}
                {filtersData && filteredTags.length === 0 && (
                  <p className="text-xs text-muted-foreground text-center py-2">Теги не найдены</p>
                )}
              </div>
            </ScrollArea>
          </div>
        </div>

        {/* Активные фильтры (бейджи) */}
        {(selectedGenres.length > 0 || selectedTags.length > 0) && (
          <div className="space-y-2">
            {selectedGenres.map(g => (
              <Badge
                key={g}
                variant="secondary"
                className="mr-1 cursor-pointer hover:bg-destructive/20 hover:text-destructive transition-colors"
                onClick={() => toggleGenre(g)}
              >
                {g} <X size={10} className="ml-1" />
              </Badge>
            ))}
            {selectedTags.map(t => (
              <Badge
                key={t}
                variant="outline"
                className="mr-1 cursor-pointer hover:bg-destructive/20 hover:text-destructive transition-colors"
                onClick={() => toggleTag(t)}
              >
                {t} <X size={10} className="ml-1" />
              </Badge>
            ))}
          </div>
        )}
      </div>

      {/* Результаты */}
      <div className="flex-1 space-y-6">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Рекомендации для вас</h1>
            <p className="text-muted-foreground mt-1">
              {isImporting
                ? "Анализируем библиотеку и формируем подборку..."
                : recommendationsData
                ? `Найдено ${recommendationsData.totalFound} игр на основе вашей статистики`
                : "Загружаем рекомендации..."}
            </p>
          </div>
          {/* Кнопка ручного обновления (после первой загрузки) */}
          {!isImporting && (recommendationsData?.recommendations.length ?? 0) > 0 && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                autoImportTriggered.current = false;
                importLibrary.mutate({ steamId });
              }}
              disabled={isImporting}
              className="flex-shrink-0"
            >
              <RefreshCw size={14} className="mr-1.5" />
              Обновить
            </Button>
          )}
        </div>

        {/* Состояние авто-импорта */}
        {isImporting && (
          <div className="flex flex-col items-center justify-center py-16 text-center border border-dashed rounded-lg bg-card/30">
            <Loader2 className="h-10 w-10 text-primary mb-4 animate-spin" />
            <h3 className="text-xl font-bold mb-2">Формируем подборку</h3>
            <p className="text-muted-foreground max-w-md">
              Загружаем вашу библиотеку Steam и подбираем игры по вашим предпочтениям. Это займёт около минуты.
            </p>
          </div>
        )}

        {/* Скелетон пока грузится запрос рекомендаций */}
        {!isImporting && recsLoading && (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="flex flex-col space-y-3">
                <Skeleton className="h-[215px] w-full rounded-md" />
                <Skeleton className="h-4 w-[250px]" />
                <Skeleton className="h-4 w-[200px]" />
              </div>
            ))}
          </div>
        )}

        {/* Нет результатов (после загрузки и импорта) */}
        {!isImporting && !recsLoading && recommendationsData?.recommendations.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed rounded-lg bg-card/30">
            <SlidersHorizontal className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-xl font-bold mb-2">Игры не найдены</h3>
            <p className="text-muted-foreground max-w-md">
              {activeFilters > 0
                ? "Попробуйте снять некоторые фильтры или обновить подборку."
                : "Не удалось сформировать подборку. Убедитесь, что библиотека Steam открыта для просмотра."}
            </p>
            {activeFilters > 0 ? (
              <Button variant="outline" size="sm" className="mt-4" onClick={clearAll}>
                Сбросить все фильтры
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => {
                  autoImportTriggered.current = false;
                  importLibrary.mutate({ steamId });
                }}
              >
                <RefreshCw size={14} className="mr-1.5" />
                Попробовать снова
              </Button>
            )}
          </div>
        )}

        {/* Сетка карточек */}
        {!isImporting && !recsLoading && (recommendationsData?.recommendations.length ?? 0) > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
            {recommendationsData!.recommendations.map(game => (
              <GameCard
                key={game.appId}
                game={game}
                isFavorite={favoriteGameIds.has(game.appId)}
                onToggleFavorite={() => handleToggleFavorite(game)}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
