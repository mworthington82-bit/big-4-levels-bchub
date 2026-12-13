import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { LevelKey } from "@/lib/journey";

/** Everything the big screen knows about a person. No email, surname or department. */
export interface Player {
  firstName: string;
  steps: number;
  level: LevelKey;
  toNext: number;
  nextLevel: LevelKey | null;
  plus: number;
  swingId: string | null;
}

export type Phase = "attract" | "name" | "count" | "ready" | "swing" | "result";

export type StrikerMsg =
  | { t: "send"; player: Player }
  | { t: "reset" }
  | { t: "mute"; muted: boolean }
  | { t: "voice"; off: boolean }
  | { t: "attract" }
  | { t: "hello" }
  | { t: "state"; phase: Phase; muted: boolean; voiceOff: boolean; name: string | null };

const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const newRoomCode = () =>
  Array.from({ length: 5 }, () => CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)]).join("");
export const cleanRoomCode = (raw: string | null | undefined) =>
  (raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5);

/** Live link between the control and the display, joined by pairing code. */
export const useStrikerChannel = (room: string | null, onMsg: (m: StrikerMsg) => void) => {
  const handler = useRef(onMsg);
  handler.current = onMsg;
  const chan = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const [joined, setJoined] = useState(false);

  useEffect(() => {
    if (!room || room.length < 5) return;
    const channel = supabase
      .channel(`striker-${room}`, { config: { broadcast: { self: false } } })
      .on("broadcast", { event: "msg" }, ({ payload }) => handler.current(payload as StrikerMsg))
      .subscribe((status) => setJoined(status === "SUBSCRIBED"));
    chan.current = channel;
    return () => {
      chan.current = null;
      setJoined(false);
      supabase.removeChannel(channel);
    };
  }, [room]);

  const send = useCallback((m: StrikerMsg) => {
    void chan.current?.send({ type: "broadcast", event: "msg", payload: m });
  }, []);

  return { send, joined };
};
