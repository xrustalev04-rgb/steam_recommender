import { useParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { 
  useGetLibraryStats, 
  getGetLibraryStatsQueryKey,
  useImportLibrary,
  getGetRecommendationsQueryKey,
  getGetLibraryQueryKey
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { Gamepad2, Clock, Trophy, BarChart3, RefreshCw } from "lucide-react";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip } from "recharts";

export default function Dashboard() {
  const params = useParams<{ steamId: string }>();
  const steamId = params.steamId!;
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: stats, isLoading: statsLoading } = useGetLibraryStats(steamId, {
    query: {
      enabled: !!steamId,
      queryKey: getGetLibraryStatsQueryKey(steamId)
    }
  });

  const importLibrary = useImportLibrary({
    mutation: {
      onSuccess: (data) => {
        toast({
          title: "Импорт завершён",
          description: data.message || `Успешно импортировано ${data.gamesImported} игр.`,
        });
        queryClient.invalidateQueries({ queryKey: getGetLibraryStatsQueryKey(steamId) });
        queryClient.invalidateQueries({ queryKey: getGetLibraryQueryKey(steamId) });
        queryClient.invalidateQueries({ queryKey: getGetRecommendationsQueryKey(steamId) });
      },
      onError: () => {
        toast({
          title: "Ошибка импорта",
          description: "Не удалось импортировать библиотеку. Убедитесь, что профиль и данные об играх открыты для всех.",
          variant: "destructive"
        });
      }
    }
  });

  const handleImport = () => {
    importLibrary.mutate({ steamId });
  };

  const isImporting = importLibrary.isPending;

  return (
    <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-500">
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Дашборд библиотеки</h1>
          <p className="text-muted-foreground mt-1">Обзор вашей игровой истории в Steam</p>
        </div>
        
        <Button 
          onClick={handleImport} 
          disabled={isImporting}
          className="bg-primary hover:bg-primary/90 text-primary-foreground font-semibold px-6"
        >
          {isImporting ? (
            <>
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
              Импортируем...
            </>
          ) : (
            <>
              <RefreshCw className="mr-2 h-4 w-4" />
              Синхронизировать
            </>
          )}
        </Button>
      </div>

      {!stats && statsLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
          <Skeleton className="h-32 rounded-xl" />
        </div>
      ) : !stats ? (
        <Card className="border-dashed bg-card/50">
          <CardContent className="flex flex-col items-center justify-center h-64 text-center">
            <Gamepad2 className="h-12 w-12 text-muted-foreground mb-4 opacity-50" />
            <h3 className="text-lg font-semibold mb-2">Данные отсутствуют</h3>
            <p className="text-muted-foreground mb-4 max-w-md">
              Синхронизируйте библиотеку Steam, чтобы получить статистику и рекомендации.
            </p>
            <Button onClick={handleImport} disabled={isImporting}>
              {isImporting ? "Импортируем..." : "Синхронизировать"}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="bg-card/50 backdrop-blur">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Всего игр</CardTitle>
                <Gamepad2 className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{stats.totalGames.toLocaleString("ru-RU")}</div>
              </CardContent>
            </Card>
            
            <Card className="bg-card/50 backdrop-blur">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Общее время</CardTitle>
                <Clock className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{Math.round(stats.totalPlaytimeHours).toLocaleString("ru-RU")} ч</div>
              </CardContent>
            </Card>

            <Card className="bg-card/50 backdrop-blur">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Среднее на игру</CardTitle>
                <BarChart3 className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{Math.round(stats.averagePlaytimeHours)} ч</div>
              </CardContent>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="bg-card/50 backdrop-blur border-card-border flex flex-col">
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Trophy className="h-5 w-5 text-primary" />
                  Самые играемые игры
                </CardTitle>
              </CardHeader>
              <CardContent className="flex-1">
                <div className="space-y-4">
                  {stats.mostPlayedGames.slice(0, 5).map((game, i) => (
                    <div key={game.appId} className="flex items-center gap-4">
                      <div className="w-8 h-8 rounded bg-secondary flex items-center justify-center font-bold text-muted-foreground">
                        #{i + 1}
                      </div>
                      <img 
                        src={game.imgIconUrl || `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.appId}/capsule_sm_120.jpg`} 
                        alt={game.name}
                        className="w-10 h-10 object-cover rounded"
                        onError={(e) => { e.currentTarget.src = `https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/${game.appId}/capsule_sm_120.jpg`; }}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium truncate">{game.name}</p>
                        <p className="text-xs text-muted-foreground">{Math.round(game.playtimeForever / 60)} ч сыграно</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card className="bg-card/50 backdrop-blur border-card-border flex flex-col">
              <CardHeader>
                <CardTitle className="text-lg">Топ жанров</CardTitle>
              </CardHeader>
              <CardContent className="flex-1 min-h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats.topGenres.slice(0, 8)} layout="vertical" margin={{ top: 0, right: 0, left: 0, bottom: 0 }}>
                    <XAxis type="number" hide />
                    <YAxis dataKey="name" type="category" width={100} axisLine={false} tickLine={false} tick={{fill: 'hsl(var(--muted-foreground))', fontSize: 12}} />
                    <Tooltip 
                      cursor={{fill: 'hsl(var(--secondary))'}}
                      contentStyle={{backgroundColor: 'hsl(var(--popover))', borderColor: 'hsl(var(--border))', borderRadius: '8px'}}
                      formatter={(value: number) => [`${value} игр`, "Количество"]}
                    />
                    <Bar dataKey="count" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
