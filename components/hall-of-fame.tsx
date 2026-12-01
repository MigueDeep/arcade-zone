"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  fetchGames,
  fetchLeaderboard,
  fetchPlayerBest,
  type GameRow,
  type LeaderboardRow,
  type PlayerBest,
} from "@/lib/supabase/scores";
import { useSession } from "@/components/session-provider";

function formatDate(iso: string): string {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

interface Loaded {
  key: string;
  rows: LeaderboardRow[] | null; // null = error
  mine: PlayerBest | null;
}

export function HallOfFame() {
  const { user, ready } = useSession();
  const [games, setGames] = useState<GameRow[] | null>(null);
  const [gamesFailed, setGamesFailed] = useState(false);
  const [tabChoice, setTabChoice] = useState<string | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  const tab = tabChoice ?? games?.[0]?.id ?? null;
  const game = games?.find((g) => g.id === tab) ?? null;
  const userName = ready ? (user?.name ?? null) : null;

  useEffect(() => {
    let cancelled = false;
    fetchGames()
      .then((g) => {
        if (cancelled) return;
        setGames(g);
        setGamesFailed(false);
      })
      .catch(() => {
        if (!cancelled) setGamesFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  const key = tab ? `${tab}|${userName ?? ""}|${attempt}` : null;

  useEffect(() => {
    if (!tab || !key || !ready) return;
    // Si el usuario cambia de pestaña antes de la respuesta, se descarta.
    let cancelled = false;
    Promise.all([
      fetchLeaderboard(tab, 12),
      userName ? fetchPlayerBest(tab, userName) : Promise.resolve(null),
    ])
      .then(([rows, mine]) => {
        if (!cancelled) setLoaded({ key, rows, mine });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ key, rows: null, mine: null });
      });
    return () => {
      cancelled = true;
    };
  }, [tab, userName, ready, key, attempt]);

  const current = loaded && loaded.key === key ? loaded : null;
  const failed = gamesFailed || (current !== null && current.rows === null);
  const loading = !failed && current === null;
  const rows = current?.rows ?? [];
  const mine = current?.mine ?? null;
  const empty = !failed && !loading && rows.length === 0;

  const slot = (i: number) => rows[i] ?? null;
  const podiumName = (i: number) => slot(i)?.name ?? "—";
  const podiumScore = (i: number) =>
    slot(i)?.score.toLocaleString("es-ES") ?? "—";
  const podiumDate = (i: number) => {
    const r = slot(i);
    return r ? formatDate(r.achievedAt) : "—";
  };

  return (
    <div className="av-hall fade-in">
      <div className="hall-head">
        <h1>SALÓN DE LA FAMA</h1>
        <p className="pixel" style={{ fontSize: 10 }}>
          LOS NOMBRES QUE NUNCA SE BORRAN DE LA PANTALLA
        </p>
      </div>

      <div className="hall-tabs">
        {(games ?? []).map((g) => (
          <button
            key={g.id}
            type="button"
            className={"chip" + (tab === g.id ? " active" : "")}
            onClick={() => setTabChoice(g.id)}
          >
            {g.title}
          </button>
        ))}
      </div>

      <div className="podium">
        <div className="podium-slot silver">
          <div className="rank-num">02</div>
          <div className="name">{podiumName(1)}</div>
          <div className="score">{podiumScore(1)}</div>
          <div className="date">{podiumDate(1)}</div>
        </div>
        <div className="podium-slot gold">
          <div
            className="pixel"
            style={{
              fontSize: 9,
              color: "var(--gold)",
              letterSpacing: "0.18em",
            }}
          >
            CAMPEÓN
          </div>
          <div className="rank-num" style={{ fontSize: 36, marginTop: 4 }}>
            01
          </div>
          <div className="name">{podiumName(0)}</div>
          <div className="score" style={{ fontSize: 20 }}>
            {podiumScore(0)}
          </div>
          <div className="date">{podiumDate(0)}</div>
        </div>
        <div className="podium-slot bronze">
          <div className="rank-num">03</div>
          <div className="name">{podiumName(2)}</div>
          <div className="score">{podiumScore(2)}</div>
          <div className="date">{podiumDate(2)}</div>
        </div>
      </div>

      <div className="hall-table">
        <div className="th">
          <div>RANGO</div>
          <div>JUGADOR</div>
          <div>PUNTUACIÓN</div>
          <div>FECHA</div>
        </div>

        {loading && (
          <div
            className="tr"
            style={{
              gridColumn: "1 / -1",
              display: "block",
              textAlign: "center",
              color: "var(--ink-faint)",
            }}
          >
            CARGANDO…
          </div>
        )}

        {failed && (
          <div
            className="tr"
            role="alert"
            style={{
              gridColumn: "1 / -1",
              display: "block",
              textAlign: "center",
              color: "var(--magenta)",
            }}
          >
            <div>NO SE PUDO CARGAR EL RANKING</div>
            <button
              type="button"
              className="btn"
              style={{ marginTop: 12 }}
              onClick={() => {
                setGamesFailed(false);
                setLoaded(null);
                setAttempt((a) => a + 1);
              }}
            >
              REINTENTAR
            </button>
          </div>
        )}

        {empty && (
          <div
            className="tr"
            style={{
              gridColumn: "1 / -1",
              display: "block",
              textAlign: "center",
              color: "var(--ink-faint)",
            }}
          >
            AÚN NO HAY PUNTUACIONES. ¡SÉ EL PRIMERO!
          </div>
        )}

        {rows.map((r, i) => (
          <div
            key={tab + r.name}
            className={
              "tr" +
              (i === 0 ? " top1" : i === 1 ? " top2" : i === 2 ? " top3" : "")
            }
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <div className="rk">#{String(r.rank).padStart(2, "0")}</div>
            <div className="pl">{r.name}</div>
            <div className="sc">{r.score.toLocaleString("es-ES")}</div>
            <div className="dt">{formatDate(r.achievedAt)}</div>
          </div>
        ))}

        {ready && user && game && current?.rows && (
          <>
            <div className="tr you-label">▸ TU MEJOR MARCA EN {game.title}</div>
            {mine ? (
              <div
                className="tr you"
                style={{ animationDelay: `${rows.length * 50 + 50}ms` }}
              >
                <div className="rk" style={{ color: "var(--yellow)" }}>
                  #{String(mine.rank).padStart(2, "0")}
                </div>
                <div className="pl" style={{ color: "var(--yellow)" }}>
                  {user.name}
                </div>
                <div
                  className="sc"
                  style={{
                    color: "var(--yellow)",
                    textShadow: "0 0 6px rgba(245,255,0,0.5)",
                  }}
                >
                  {mine.score.toLocaleString("es-ES")}
                </div>
                <div className="dt">{formatDate(mine.achievedAt)}</div>
              </div>
            ) : (
              <div
                className="tr you"
                style={{
                  gridColumn: "1 / -1",
                  display: "block",
                  textAlign: "center",
                  color: "var(--ink-faint)",
                }}
              >
                AÚN NO TIENES PUNTUACIONES
              </div>
            )}
          </>
        )}
      </div>

      <div style={{ textAlign: "center", marginTop: 32 }}>
        <Link href="/juegos" className="btn lg">
          VOLVER A LA BIBLIOTECA
        </Link>
      </div>
    </div>
  );
}
