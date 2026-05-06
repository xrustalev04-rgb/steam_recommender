import { useParams, Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetFavorites,
  useRemoveFavorite,
  getGetFavoritesQueryKey
} from "@workspace/api-client-react";
import { GameCard } from "@/components/GameCard";
import { Skeleton } from "@/components/ui/skeleton";
import { Star, Library } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function Favorites() {
  const params = useParams<{ steamId: string }>();
  const steamId = params.steamId!;
  const queryClient = useQueryClient();

  const { data: favorites, isLoading } = useGetFavorites({ steamId }, {
    query: {
      enabled: !!steamId,
      queryKey: getGetFavoritesQueryKey({ steamId })
    }
  });

  const removeFavorite = useRemoveFavorite({
    mutation: {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: getGetFavoritesQueryKey({ steamId }) });
      }
    }
  });

  const handleRemoveFavorite = (gameId: number) => {
    removeFavorite.mutate({ gameId, data: { steamId } });
  };

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight flex items-center gap-3">
            <Star className="text-yellow-400 fill-yellow-400" />
            Избранное
          </h1>
          <p className="text-muted-foreground mt-1">Сохранённые игры для ознакомления</p>
        </div>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="flex flex-col space-y-3">
              <Skeleton className="h-[215px] w-full rounded-md" />
              <Skeleton className="h-4 w-[250px]" />
              <Skeleton className="h-4 w-[200px]" />
            </div>
          ))}
        </div>
      ) : !favorites || favorites.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-20 text-center border border-dashed border-card-border rounded-lg bg-card/30">
          <Star className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
          <h3 className="text-xl font-bold mb-2">Избранное пусто</h3>
          <p className="text-muted-foreground mb-6 max-w-md">
            Вы ещё не сохранили ни одной игры. Перейдите в раздел рекомендаций, чтобы найти игры, которые вам понравятся.
          </p>
          <Link href={`/recommendations/${steamId}`}>
            <Button className="bg-primary hover:bg-primary/90 text-primary-foreground">
              <Library className="mr-2 h-4 w-4" />
              Смотреть рекомендации
            </Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-6">
          {favorites.map((game) => (
            <GameCard 
              key={game.gameId} 
              game={game} 
              isFavorite={true}
              onToggleFavorite={() => handleRemoveFavorite(game.gameId)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
