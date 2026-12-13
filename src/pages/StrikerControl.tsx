import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { cleanRoomCode, useStrikerChannel, type Phase } from "@/lib/striker/channel";
import { fetchAllStaff, preparePlayer, usernameOf, type StaffRow } from "@/lib/striker/lookup";
import { ST, useStrikerFont } from "@/lib/striker/theme";

const ROOM_KEY = "striker_control_room";
const PHASE_TEXT: Record<Phase, string> = {
  attract: "Idle, ready for the next person",
  name: "Showing the name",
  count: "Counting down",
  ready: "Waiting for the hit",
  swing: "Mid-swing",
  result: "Showing the result",
};

const btn = (primary = false): React.CSSProperties => ({
  minHeight: 52, padding: "0 16px", borderRadius: 10, border: primary ? 0 : `1px solid ${ST.faint}`,
  background: primary ? ST.orange : "transparent", color: ST.cream, fontFamily: ST.font, fontSize: 17, fontWeight: 800, cursor: "pointer",
});

const StrikerControl = () => {
  useStrikerFont();
  const [params, setParams] = useSearchParams();
  const room = cleanRoomCode(params.get("room")) || cleanRoomCode(localStorage.getItem(ROOM_KEY));
  const [codeDraft, setCodeDraft] = useState(room);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [display, setDisplay] = useState<{ phase: Phase; muted: boolean; voiceOff: boolean; name: string | null } | null>(null);
  const lastSeen = useRef(0);
  const [online, setOnline] = useState(false);

  useEffect(() => {
    document.title = "Strength Test control";
    if (room) localStorage.setItem(ROOM_KEY, room);
  }, [room]);

  const { send, joined } = useStrikerChannel(room || null, (m) => {
    if (m.t === "state") {
      lastSeen.current = Date.now();
      setOnline(true);
      setDisplay({ phase: m.phase, muted: m.muted, voiceOff: !!m.voiceOff, name: m.name });
    }
  });

  // Ask the display to report in, and notice when it goes quiet.
  useEffect(() => {
    if (!joined) return setOnline(false);
    send({ t: "hello" });
    const id = window.setInterval(() => {
      send({ t: "hello" });
      setOnline(Date.now() - lastSeen.current < 12000);
    }, 4000);
    return () => window.clearInterval(id);
  }, [joined, send]);

  const { data: staff = [], isLoading, isError } = useQuery({ queryKey: ["striker", "staff"], queryFn: fetchAllStaff, staleTime: 5 * 60 * 1000 });

  const matches = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (term.length < 2) return [];
    return staff
      .filter((s) => (s.name ?? "").toLowerCase().includes(term) || usernameOf(s.email).includes(term))
      .slice(0, 12);
  }, [q, staff]);

  const sendUp = async (row: StaffRow) => {
    setBusy(row.email);
    setNote("");
    try {
      // Progress is read fresh each time, so a knowledge check done at the stall counts.
      const player = await preparePlayer(row);
      send({ t: "send", player });
      setNote(`${player.firstName} sent up: ${player.steps} of 9, ${player.level}${player.plus ? `, +${player.plus} since last swing` : ""}`);
      setQ("");
    } catch {
      setNote("Could not look that person up. Try again.");
    } finally {
      setBusy(null);
    }
  };

  const muted = display?.muted ?? false;
  const voiceOff = display?.voiceOff ?? false;

  return (
    <div style={{ minHeight: "100vh", background: ST.ground, color: ST.cream, fontFamily: ST.font }}>
      <div style={{ maxWidth: 560, margin: "0 auto", padding: "20px 16px 48px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
          <h1 style={{ fontSize: 28, fontWeight: 900, letterSpacing: -0.5, margin: 0, fontFamily: ST.font, color: ST.cream }}>Strength Test control</h1>
          <Link to="/admin" style={{ color: ST.dim, fontSize: 15 }}>Admin</Link>
        </div>

        <div style={{ marginTop: 16, display: "flex", gap: 10, alignItems: "center" }}>
          <input
            value={codeDraft}
            onChange={(e) => setCodeDraft(cleanRoomCode(e.target.value))}
            aria-label="Pairing code"
            placeholder="Code"
            autoCapitalize="characters"
            style={{ width: 120, minHeight: 48, padding: "0 12px", fontSize: 20, fontWeight: 800, letterSpacing: 3, fontFamily: ST.font, background: "transparent", color: ST.cream, border: `1px solid ${ST.faint}`, borderRadius: 10 }}
          />
          <button
            type="button"
            style={btn()}
            disabled={codeDraft.length < 5}
            onClick={() => setParams((p) => { const n = new URLSearchParams(p); n.set("room", codeDraft); return n; })}
          >
            Pair
          </button>
          <div role="status" style={{ fontSize: 15, lineHeight: 1.25, color: online ? ST.cream : ST.dim }}>
            {!room ? "Enter the code shown on the big screen" : online ? "Display connected" : joined ? "Waiting for the display" : "Connecting"}
          </div>
        </div>

        {display && online && (
          <div style={{ marginTop: 14, fontSize: 16, color: ST.dim }}>
            {display.name ? `${display.name}: ` : ""}{PHASE_TEXT[display.phase]}
          </div>
        )}

        <label htmlFor="striker-search" style={{ display: "block", marginTop: 24, fontSize: 15, color: ST.dim }}>Who is stepping up?</label>
        <input
          id="striker-search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or username"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
          style={{ width: "100%", minHeight: 58, marginTop: 6, padding: "0 16px", fontSize: 21, fontFamily: ST.font, background: ST.cream, color: ST.ink, border: 0, borderRadius: 10, boxSizing: "border-box" }}
        />
        {isLoading && <p style={{ color: ST.dim, marginTop: 10 }}>Loading staff list</p>}
        {isError && <p style={{ marginTop: 10 }}>The staff list did not load. Refresh the page.</p>}

        <ul style={{ listStyle: "none", padding: 0, margin: "10px 0 0", display: "grid", gap: 8 }}>
          {matches.map((s) => (
            <li key={s.email}>
              <button
                type="button"
                disabled={busy !== null}
                onClick={() => void sendUp(s)}
                style={{ ...btn(), width: "100%", minHeight: 62, textAlign: "left", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, opacity: busy && busy !== s.email ? 0.5 : 1 }}
              >
                <span>
                  <span style={{ display: "block", fontSize: 19 }}>{s.name || usernameOf(s.email)}</span>
                  <span style={{ display: "block", fontSize: 14, fontWeight: 400, color: ST.dim }}>{usernameOf(s.email)}</span>
                </span>
                <span style={{ color: ST.orange, fontSize: 15, whiteSpace: "nowrap" }}>{busy === s.email ? "Sending" : "Send up"}</span>
              </button>
            </li>
          ))}
        </ul>
        {q.trim().length >= 2 && !isLoading && matches.length === 0 && <p style={{ color: ST.dim, marginTop: 10 }}>No one matches that.</p>}
        {note && <p role="status" style={{ marginTop: 14, fontSize: 17 }}>{note}</p>}

        <div style={{ marginTop: 32, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
          <button type="button" style={btn()} onClick={() => { send({ t: "mute", muted: !muted }); setDisplay((d) => (d ? { ...d, muted: !muted } : d)); }}>
            {muted ? "Sound on" : "Mute"}
          </button>
          <button type="button" style={btn()} onClick={() => { send({ t: "voice", off: !voiceOff }); setDisplay((d) => (d ? { ...d, voiceOff: !voiceOff } : d)); }}>
            {voiceOff ? "Voice on" : "Voice off"}
          </button>
          <button type="button" style={{ ...btn(), gridColumn: "1 / -1" }} onClick={() => send({ t: "attract" })}>Attract mode</button>
          <button
            type="button"
            style={{ ...btn(), gridColumn: "1 / -1" }}
            onClick={() => { if (window.confirm("Clear today's score to beat and fastest hand?")) { send({ t: "reset" }); setNote("Score to beat and fastest hand cleared."); } }}
          >
            Reset score to beat and fastest hand
          </button>
        </div>
      </div>
    </div>
  );
};

export default StrikerControl;
