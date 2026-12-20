import { useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";

export interface VacancyInfo {
  id: number;
  enrolledCount: number;
  maxStudents: number;
  isFull: boolean;
}

export function useVacancies() {
  const [vacancies, setVacancies] = useState<Record<number, VacancyInfo>>({});
  const [connected, setConnected] = useState(false);
  const socketRef = useRef<Socket | null>(null);

  useEffect(() => {
    const socket = io(window.location.origin, {
      path: "/socket.io",
      transports: ["websocket", "polling"],
    });

    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
    });

    socket.on("disconnect", () => {
      setConnected(false);
    });

    socket.on("vacancies_update", (data: VacancyInfo[]) => {
      const map: Record<number, VacancyInfo> = {};
      for (const item of data) {
        map[item.id] = item;
      }
      setVacancies(map);
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  return { vacancies, connected };
}
