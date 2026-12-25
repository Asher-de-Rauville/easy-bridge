import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { GameType, isTableCode, tidyTableCode } from '@easy-bridge/engine';
import { supabase } from '@/lib/supabase';
import { ApiError } from '@/lib/api';
import { tableRequest } from '@/game/useOnlineGame';
import { useAccount } from './account';

export interface TableInvite {
  tableId: string;
  code: string;
  type: GameType;
  status: 'lobby' | 'playing';
  from: { id: string; name: string; surname: string };
  at: string;
}

export interface MyTable {
  tableId: string;
  code: string;
  type: GameType;
  status: 'lobby' | 'playing';
  people: number;
}

interface TablesContext {
  invites: TableInvite[];
  tables: MyTable[];
  refresh: () => Promise<void>;
  /** Join by a 4-letter code. Resolves to an error sentence, or null once you are at the table. */
  joinByCode: (code: string) => Promise<string | null>;
  /** Accept an invitation. */
  accept: (invite: TableInvite) => Promise<string | null>;
  /** "Not now". */
  dismiss: (tableId: string) => Promise<void>;
  /**
   * Invite a friend to the table you have open. Resolves to a sentence to show,
   * or null when you have no open table (open one first).
   */
  inviteFriend: (friendId: string, friendName: string) => Promise<string | null>;
}

const Ctx = createContext<TablesContext | null>(null);

export function TablesProvider({ children }: { children: React.ReactNode }) {
  const { session, mode } = useAccount();
  const userId = session?.user.id ?? null;
  const [invites, setInvites] = useState<TableInvite[]>([]);
  const [tables, setTables] = useState<MyTable[]>([]);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  const refresh = useCallback(async () => {
    if (!supabase || !userId || mode !== 'server') {
      setInvites([]);
      setTables([]);
      return;
    }
    const [i, t] = await Promise.all([supabase.rpc('my_table_invites'), supabase.rpc('my_tables')]);
    if (!alive.current) return;
    if (!i.error) setInvites((i.data as TableInvite[]) ?? []);
    if (!t.error) setTables((t.data as MyTable[]) ?? []);
  }, [userId, mode]);

  useEffect(() => {
    refresh();
    if (!supabase || !userId) return;
    const channel = supabase
      .channel('invites:' + userId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'table_invites', filter: `to_user=eq.${userId}` }, () => refresh())
      .subscribe();
    const timer = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 30_000);
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh(); });
    return () => {
      clearInterval(timer);
      sub.remove();
      supabase?.removeChannel(channel);
    };
  }, [userId, refresh]);

  const go = (tableId: string) => router.push({ pathname: '/table', params: { id: tableId } });

  const value = useMemo<TablesContext>(() => ({
    invites, tables, refresh,
    async joinByCode(raw) {
      const code = tidyTableCode(raw);
      if (!isTableCode(code)) return 'A table code is 4 letters, like KBRW.';
      try {
        const v = await tableRequest({ op: 'join', code });
        go(v.table.id);
        refresh();
        return null;
      } catch (e) {
        return e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection.';
      }
    },
    async accept(invite) {
      setInvites((list) => list.filter((x) => x.tableId !== invite.tableId));
      try {
        await tableRequest({ op: 'join', tableId: invite.tableId });
        go(invite.tableId);
        refresh();
        return null;
      } catch (e) {
        refresh();
        return e instanceof ApiError ? e.message : 'Could not reach the server. Check your connection.';
      }
    },
    async dismiss(tableId) {
      setInvites((list) => list.filter((x) => x.tableId !== tableId));
      await supabase?.rpc('dismiss_table_invite', { p_table: tableId });
    },
    async inviteFriend(friendId, friendName) {
      if (!supabase) return null;
      const { data } = await supabase.rpc('my_tables');
      const open = ((data as MyTable[]) ?? [])[0];
      if (!open) return null;
      const { error } = await supabase.rpc('invite_to_table', { p_table: open.tableId, p_friend: friendId });
      if (error) {
        if (error.message.includes('already-at-table')) return `${friendName} is already at your table ${open.code}.`;
        return `Could not invite ${friendName}. Please try again.`;
      }
      return `Invited ${friendName} to your table ${open.code}.`;
    },
  }), [invites, tables, refresh]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTables(): TablesContext {
  const c = useContext(Ctx);
  if (!c) throw new Error('useTables outside TablesProvider');
  return c;
}
