import React, { useState, useEffect } from 'react';
import { supabase } from "../utils/supabase";
import { Trophy, ArrowLeft, Users, X, Award, Share2 } from 'lucide-react';

export const GroupTournaments = ({ onBack, onTournamentCreated, existingTournamentId }: { onBack: () => void, onTournamentCreated?: () => void, existingTournamentId?: string }) => {
  const [teams, setTeams] = useState<any[]>([]);
  const [players, setPlayers] = useState<any[]>([]);
  const [selectedTeams, setSelectedTeams] = useState<any[]>([]);
  const [groups, setGroups] = useState<{name: string, teams: any[], matches: any[]}[]>([]);
  const [numGroups, setNumGroups] = useState(2);
  const [matchMode, setMatchMode] = useState<'andata' | 'andata_ritorno'>('andata_ritorno');
  const [tournamentId, setTournamentId] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<any | null>(null);
  const [matchEvents, setMatchEvents] = useState<any[]>([]);
  const [allEvents, setAllEvents] = useState<any[]>([]);
  const [user, setUser] = useState<any>(null);
  const [activeTab, setActiveTab] = useState<'gironi' | 'marcatori' | 'assist' | 'finale'>('gironi');
  const [playoffMatches, setPlayoffMatches] = useState<any[]>([]);
  const [playoffGenerated, setPlayoffGenerated] = useState(false);
  const [overtimeType, setOvertimeType] = useState<string>('');
  const [overtimeWinnerId, setOvertimeWinnerId] = useState<string>('');
  const [extraTimeA, setExtraTimeA] = useState<number>(0);
  const [extraTimeB, setExtraTimeB] = useState<number>(0);
  const [tournamentName, setTournamentName] = useState<string>('');
  const [tournamentLogo, setTournamentLogo] = useState<string>('');
const [groupMode, setGroupMode] = useState<'auto' | 'manual'>('auto');
const [isReplaceOpen, setIsReplaceOpen] = useState(false);
const [replaceOldId, setReplaceOldId] = useState('');
const [replaceNewId, setReplaceNewId] = useState('');
const [manualAssignments, setManualAssignments] = useState<Record<string, number>>({});
const manualValid = groupMode === 'auto' || (
  selectedTeams.every(t => manualAssignments[t.id] !== undefined && manualAssignments[t.id] < numGroups) &&
  Array.from({ length: numGroups }, (_, g) => selectedTeams.filter(t => manualAssignments[t.id] === g).length).every(c => c >= 2)
);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setUser(session?.user ?? null));
    const loadData = async () => {
      const { data: teamsData } = await supabase.from('teams').select('*');
      const { data: playersData } = await supabase.from('players').select('*');
      if (teamsData) setTeams(teamsData);
      if (playersData) setPlayers(playersData);
    };
    loadData();
  }, []);

  useEffect(() => {
    if (existingTournamentId) {
      loadExistingTournament(existingTournamentId);
    }
  }, [existingTournamentId]);

  const loadExistingTournament = async (tId: string) => {
    try {
      setTournamentId(tId);
      const { data: matchesData } = await supabase.from('matches').select('*').eq('tournament_id', tId);
      if (!matchesData) return;
      const gironeMatches = matchesData.filter(m => m.match_type?.startsWith('girone_'));
      const playoffMatchesData = matchesData.filter(m => m.match_type === 'playoff');
      const groupNames = [...new Set(gironeMatches.map(m => m.match_type.replace('girone_', '')))].sort();
      const allTeamIds = [...new Set([
        ...gironeMatches.map(m => m.team_a_id),
        ...gironeMatches.map(m => m.team_b_id),
        ...playoffMatchesData.map(m => m.team_a_id),
        ...playoffMatchesData.map(m => m.team_b_id)
      ].filter(Boolean))];
      const { data: teamsData } = await supabase.from('teams').select('*').in('id', allTeamIds);
      const teamsMap: Record<string, any> = {};
      teamsData?.forEach(t => { teamsMap[t.id] = t; });
      if (teamsData) setTeams(prev => {
        const existingIds = new Set(prev.map(t => t.id));
        return [...prev, ...teamsData.filter(t => !existingIds.has(t.id))];
      });
      const reconstructedGroups = groupNames.map(groupName => {
        const gMatches = gironeMatches.filter(m => m.match_type === `girone_${groupName}`);
        const groupTeamIds = [...new Set([...gMatches.map(m => m.team_a_id), ...gMatches.map(m => m.team_b_id)].filter(Boolean))];
        const groupTeams = groupTeamIds.map(id => teamsMap[id]).filter(Boolean).sort((a: any, b: any) => a.name.localeCompare(b.name, 'it'));
        const matches = gMatches.map(m => ({
          id: m.id, teamA: teamsMap[m.team_a_id], teamB: teamsMap[m.team_b_id],
          scoreA: m.score_a, scoreB: m.score_b, played: m.status === 'finished', giornata: m.round, isReturn: m.is_return_match, forfeit: m.forfeit
        }));
        return { name: groupName, teams: groupTeams, matches };
      });
            setGroups(reconstructedGroups);
      const allMatchIds = matchesData.map((m: any) => m.id);
      if (allMatchIds.length > 0) {
        const { data: eventsData } = await supabase.from('match_events').select('*').in('match_id', allMatchIds);
        if (eventsData) setAllEvents(eventsData.map((e: any) => ({ id: e.id, matchId: e.match_id, playerId: e.player_id, type: e.event_type })));
      }
      if (playoffMatchesData.length > 0) {
        const loadedPlayoffMatches = playoffMatchesData
          .sort((a, b) => b.round - a.round || a.position_in_round - b.position_in_round)
          .map(m => ({
            id: m.id, teamA: teamsMap[m.team_a_id] || null, teamB: teamsMap[m.team_b_id] || null,
            scoreA: m.score_a, scoreB: m.score_b, played: m.status === 'finished',
            round: m.round, positionInRound: m.position_in_round, nextMatchId: m.next_match_id,
            overtimeType: m.overtime_type, winnerId: m.winner_id, extraTimeA: m.extra_time_a || 0, extraTimeB: m.extra_time_b || 0, forfeit: m.forfeit
          }));
        setPlayoffMatches(loadedPlayoffMatches);
        setPlayoffGenerated(true);
      }
    } catch (error: any) {
      console.error('Errore caricamento torneo esistente:', error);
    }
  };

    const handleLogoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const max = 200;
        const scale = Math.min(max / img.width, max / img.height, 1);
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setTournamentLogo(canvas.toDataURL('image/jpeg', 0.7));
      };
      img.src = reader.result as string;
    };
    reader.readAsDataURL(file);
  };

  const createGroups = async () => {
    if (selectedTeams.length < 3 || !user) return;
    try {
      const { data: tournament, error: tErr } = await supabase
        .from('tournaments')
        .insert([{ name: tournamentName.trim() || `Torneo Gironi ${new Date().toLocaleDateString('it-IT')}`, type: 'league', max_teams: selectedTeams.length, status: 'attivo', user_id: user.id, logo_url: tournamentLogo || null }])
        .select().single();
      if (tErr) throw tErr;
      setTournamentId(tournament.id);
      await supabase.from('tournament_teams').insert(selectedTeams.map(t => ({ tournament_id: tournament.id, club_id: t.id })));
      const shuffled = [...selectedTeams];
for (let i = shuffled.length - 1; i > 0; i--) {
  const j = Math.floor(Math.random() * (i + 1));
  [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
}
      const groupNames = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
      const newGroups: any[] = Array.from({ length: numGroups }, (_, i) => ({ name: groupNames[i], teams: [], matches: [] }));
            if (groupMode === 'manual') {
        selectedTeams.forEach(team => {
          const gi = manualAssignments[team.id];
          if (gi !== undefined && newGroups[gi]) newGroups[gi].teams.push(team);
        });
      } else {
        shuffled.forEach((team, i) => newGroups[i % numGroups].teams.push(team));
      }
      for (const group of newGroups) {
        const matchesToInsert: any[] = [];
                const tlist: any[] = [...group.teams];
        if (tlist.length % 2 !== 0) tlist.push(null);
        const nT = tlist.length;
        const nRounds = nT - 1;
        for (let r = 0; r < nRounds; r++) {
          for (let i = 0; i < nT / 2; i++) {
            const a = tlist[i]; const b = tlist[nT - 1 - i];
            if (!a || !b) continue;
            matchesToInsert.push({ tournament_id: tournament.id, team_a_id: a.id, team_b_id: b.id, score_a: 0, score_b: 0, status: 'scheduled', round: r + 1, match_type: `girone_${group.name}`, is_return_match: false, user_id: user.id });
            if (matchMode === 'andata_ritorno') {
              matchesToInsert.push({ tournament_id: tournament.id, team_a_id: b.id, team_b_id: a.id, score_a: 0, score_b: 0, status: 'scheduled', round: nRounds + r + 1, match_type: `girone_${group.name}`, is_return_match: true, user_id: user.id });
            }
          }
          tlist.splice(1, 0, tlist.pop());
        }
        const { data: savedMatches } = await supabase.from('matches').insert(matchesToInsert).select();
        if (savedMatches) {
          group.matches = savedMatches.map((m: any) => ({
            id: m.id, teamA: group.teams.find((t: any) => t.id === m.team_a_id), teamB: group.teams.find((t: any) => t.id === m.team_b_id),
            scoreA: m.score_a, scoreB: m.score_b, played: m.status === 'finished', giornata: m.round, isReturn: m.is_return_match, forfeit: m.forfeit
          }));
        }
      }
      setGroups(newGroups);
      if (onTournamentCreated) onTournamentCreated();
    } catch (error: any) {
      alert('Errore: ' + error.message);
    }
  };

  const updateScore = async (groupIdx: number, matchIdx: number, scoreA: number, scoreB: number) => {
    const match = groups[groupIdx].matches[matchIdx];
    await supabase.from('matches').update({ score_a: scoreA, score_b: scoreB, status: 'finished' }).eq('id', match.id);
    const newGroups = [...groups];
    newGroups[groupIdx].matches[matchIdx] = { ...match, scoreA, scoreB, played: true };
    setGroups(newGroups);
  };

  const openMatchReport = async (match: any) => {
    setSelectedMatch(match);
    setOvertimeType(match.overtimeType || '');
    setOvertimeWinnerId(match.winnerId || '');
    setExtraTimeA(match.extraTimeA || 0);
    setExtraTimeB(match.extraTimeB || 0);
    const { data } = await supabase.from('match_events').select('*').eq('match_id', match.id);
    if (data) setMatchEvents(data.map((e: any) => ({ id: e.id, matchId: e.match_id, playerId: e.player_id, type: e.event_type })));
  };

  const resetMatch = async (match: any) => {
    try {
      for (const event of matchEvents) {
        await supabase.from('match_events').delete().eq('id', event.id);
      }

      const isPlayoffMatch = typeof match.round !== 'undefined';

      await supabase.from('matches').update({
        score_a: 0, score_b: 0, status: 'scheduled', forfeit: null,
        overtime_type: null, winner_id: null, extra_time_a: 0, extra_time_b: 0
      }).eq('id', match.id);

      if (isPlayoffMatch) {
        const matchIdx = playoffMatches.findIndex(m => m.id === match.id);
        const updatedMatches = [...playoffMatches];
        updatedMatches[matchIdx] = { ...updatedMatches[matchIdx], scoreA: 0, scoreB: 0, played: false, overtimeType: null, winnerId: null, extraTimeA: 0, extraTimeB: 0 };

        if (match.nextMatchId) {
          const isTeamB = match.positionInRound % 2 !== 0;
          const nextMatchIndex = updatedMatches.findIndex(m => m.id === match.nextMatchId);
          if (nextMatchIndex !== -1) {
            const field = isTeamB ? 'teamB' : 'teamA';
            updatedMatches[nextMatchIndex] = { ...updatedMatches[nextMatchIndex], [field]: null };
            await supabase.from('matches').update({ [isTeamB ? 'team_b_id' : 'team_a_id']: null }).eq('id', match.nextMatchId);
          }
        }
        setPlayoffMatches(updatedMatches);
      } else {
        const newGroups = groups.map(g => ({
          ...g,
          matches: g.matches.map((m: any) => m.id === match.id ? { ...m, scoreA: 0, scoreB: 0, played: false, forfeit: null } : m)
        }));
        setGroups(newGroups);
      }

      setOvertimeType('');
      setOvertimeWinnerId('');
      setExtraTimeA(0);
      setExtraTimeB(0);
      setMatchEvents([]);
      setAllEvents(allEvents.filter(e => !matchEvents.find(me => me.id === e.id)));
      setSelectedMatch(null);
    } catch (error: any) {
      alert('Errore reset partita: ' + error.message);
    }
};

    const replaceTeam = async () => {
    if (!tournamentId || !replaceOldId || !replaceNewId) return;
    try {
      await supabase.from('matches').update({ team_a_id: replaceNewId }).eq('tournament_id', tournamentId).eq('team_a_id', replaceOldId);
      await supabase.from('matches').update({ team_b_id: replaceNewId }).eq('tournament_id', tournamentId).eq('team_b_id', replaceOldId);
      await supabase.from('tournament_teams').update({ club_id: replaceNewId }).eq('tournament_id', tournamentId).eq('club_id', replaceOldId);
      await loadExistingTournament(tournamentId);
      setIsReplaceOpen(false);
      setReplaceOldId('');
      setReplaceNewId('');
    } catch (error: any) {
      alert('Errore sostituzione squadra: ' + error.message);
    }
  };

      const changeReportScore = async (sA: number, sB: number) => {
    if (!selectedMatch) return;
    const id = selectedMatch.id;
    if (typeof selectedMatch.round !== 'undefined') {
      const idx = playoffMatches.findIndex(m => m.id === id);
      await updatePlayoffScore(idx, sA, sB);
    } else {
      const gi = groups.findIndex(g => g.matches.some((m: any) => m.id === id));
      const mi = groups[gi].matches.findIndex((m: any) => m.id === id);
      await updateScore(gi, mi, sA, sB);
    }
    setSelectedMatch((prev: any) => ({ ...prev, scoreA: sA, scoreB: sB, played: true }));
  };

  const toggleForfeit = async (side: 'home' | 'away') => {
    if (!selectedMatch) return;
    const isPlayoff = typeof selectedMatch.round !== 'undefined';
    const newForfeit = selectedMatch.forfeit === side ? null : side;
    const sA = newForfeit === 'home' ? 1 : newForfeit === 'away' ? 0 : selectedMatch.scoreA;
    const sB = newForfeit === 'away' ? 1 : newForfeit === 'home' ? 0 : selectedMatch.scoreB;
    const id = selectedMatch.id;
    if (isPlayoff) {
      const idx = playoffMatches.findIndex(m => m.id === id);
      await updatePlayoffScore(idx, sA, sB);
      setPlayoffMatches(prev => prev.map(m => m.id === id ? { ...m, forfeit: newForfeit } : m));
    } else {
      const gi = groups.findIndex(g => g.matches.some((m: any) => m.id === id));
      const mi = groups[gi].matches.findIndex((m: any) => m.id === id);
      await updateScore(gi, mi, sA, sB);
      setGroups(prev => prev.map(g => ({ ...g, matches: g.matches.map((m: any) => m.id === id ? { ...m, forfeit: newForfeit } : m) })));
    }
    await supabase.from('matches').update({ forfeit: newForfeit }).eq('id', id);
    setSelectedMatch((prev: any) => ({ ...prev, scoreA: sA, scoreB: sB, forfeit: newForfeit }));
  };

  const addEvent = async (playerId: string, type: 'gol' | 'assist') => {
    if (!selectedMatch || !user) return;
    const player = players.find(p => p.id === playerId);
    if (!player) return;
    const isTeamA = player.team_id === selectedMatch.teamA?.id;
    const currentGoals = matchEvents.filter(e => e.type === 'gol' && players.find(p => p.id === e.playerId)?.team_id === player.team_id).length;
    const scoreLimit = isTeamA ? selectedMatch.scoreA : selectedMatch.scoreB;
    if (type === 'gol' && currentGoals >= scoreLimit) { alert(`Hai già assegnato tutti i ${scoreLimit} gol per questa squadra.`); return; }
    const { data } = await supabase.from('match_events').insert([{ match_id: selectedMatch.id, player_id: playerId, event_type: type }]).select().single();
    if (data) {
      const newEvent = { id: data.id, matchId: data.match_id, playerId: data.player_id, type: data.event_type };
      setMatchEvents([...matchEvents, newEvent]);
      setAllEvents([...allEvents, newEvent]);
    }
  };

  const removeEvent = async (eventId: string) => {
    await supabase.from('match_events').delete().eq('id', eventId);
    setMatchEvents(matchEvents.filter(e => e.id !== eventId));
    setAllEvents(allEvents.filter(e => e.id !== eventId));
  };

  const getGroupStandings = (group: any) => {
    const stats: Record<string, any> = {};
    group.teams.forEach((t: any) => { stats[t.id] = { id: t.id, name: t.name, groupName: group.name, p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 }; });
    const fm = group.matches.filter((m: any) => m.played);
    fm.forEach((m: any) => {
      const sA = stats[m.teamA?.id]; const sB = stats[m.teamB?.id];
      if (!sA || !sB) return;
      sA.p++; sB.p++;
      sA.gf += m.scoreA; sA.ga += m.scoreB;
      sB.gf += m.scoreB; sB.ga += m.scoreA;
      if (m.scoreA > m.scoreB) { sA.w++; sB.l++; sA.pts += 3; }
      else if (m.scoreB > m.scoreA) { sB.w++; sA.l++; sB.pts += 3; }
      else { sA.d++; sB.d++; sA.pts++; sB.pts++; }
    });
    const h2h = (a: any, b: any) => {
      let pA = 0, pB = 0, drA = 0;
      fm.filter((m: any) => (m.teamA?.id === a.id && m.teamB?.id === b.id) || (m.teamA?.id === b.id && m.teamB?.id === a.id)).forEach((m: any) => {
        if (m.teamA?.id === a.id) { drA += m.scoreA - m.scoreB; if (m.scoreA > m.scoreB) pA += 3; else if (m.scoreA === m.scoreB) { pA++; pB++; } else pB += 3; }
        else { drA += m.scoreB - m.scoreA; if (m.scoreB > m.scoreA) pA += 3; else if (m.scoreA === m.scoreB) { pA++; pB++; } else pB += 3; }
      });
      return { pA, pB, drA };
    };
    return Object.values(stats).sort((a: any, b: any) => {
      if (b.pts !== a.pts) return b.pts - a.pts;
      const drA = (a.gf - a.ga); const drB = (b.gf - b.ga);
      if (drA !== drB) return drB - drA;
      const h = h2h(a, b);
      if (h.pA !== h.pB) return h.pB - h.pA;
      return -h.drA;
    });
  };

  const allGroupMatchesPlayed = () => {
    return groups.length > 0 && groups.every(g => g.matches.every((m: any) => m.played));
  };

  const generatePlayoff = async () => {
    if (!tournamentId || !user) return;
    const groupStandings = groups.map(g => ({ groupName: g.name, standings: getGroupStandings(g) }));
    const firsts = groupStandings.map(g => ({ ...g.standings[0], position: 1 }));
    const seconds = groupStandings.map(g => ({ ...g.standings[1], position: 2 }));
    const thirds = groupStandings.filter(g => g.standings.length >= 3).map(g => ({ ...g.standings[2], position: 3 }));
    let qualifiedTeams = [...firsts, ...seconds];
    let bracketSize = 2;
    while (bracketSize < qualifiedTeams.length) bracketSize *= 2;
    if (qualifiedTeams.length < bracketSize && thirds.length > 0) {
      const sortedThirds = thirds
  .map((t: any) => ({ ...t, tiebreak: Math.random() }))
  .sort((a: any, b: any) => {
    const ppgA = a.p > 0 ? a.pts / a.p : 0;
    const ppgB = b.p > 0 ? b.pts / b.p : 0;
    return (ppgB - ppgA) || ((b.gf - b.ga) - (a.gf - a.ga)) || (b.gf - a.gf) || (b.tiebreak - a.tiebreak);
  });
      qualifiedTeams = [...qualifiedTeams, ...sortedThirds.slice(0, bracketSize - qualifiedTeams.length)];
    }
            const shuffleArr = (arr: any[]) => {
      const a = [...arr];
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    };
    const byStrength = (a: any, b: any) =>
      (a.position - b.position) ||
      ((b.p > 0 ? b.pts / b.p : 0) - (a.p > 0 ? a.pts / a.p : 0)) ||
      ((b.gf - b.ga) - (a.gf - a.ga)) ||
      (b.gf - a.gf);
    // prime ordinate dalla migliore, poi le altre dalla peggiore alla migliore
    const topSeeds = qualifiedTeams.filter((t: any) => t.position === 1).sort(byStrength);
    const others = qualifiedTeams.filter((t: any) => t.position !== 1).sort((a: any, b: any) => byStrength(b, a));
    const used = new Set<string>();
    let matchups: any[] = [];
    const tryBuild = (): boolean => {
      matchups = [];
      used.clear();
      const pool = [...others];
      // ogni prima prende l'avversaria più debole disponibile di un altro girone
      for (const seed of topSeeds) {
        const opp = pool.find((t: any) => !used.has(t.id) && t.groupName !== seed.groupName);
        if (!opp) return false;
        used.add(opp.id);
        matchups.push({ teamA: seed, teamB: opp });
      }
      // le squadre restanti si affrontano tra loro, mai stesso girone
      const rest = pool.filter((t: any) => !used.has(t.id));
      const solveRest = (arr: any[]): any[] | null => {
        if (arr.length === 0) return [];
        const [first, ...tail] = arr;
        for (let j = 0; j < tail.length; j++) {
          if (tail[j].groupName === first.groupName) continue;
          const sub = solveRest([...tail.slice(0, j), ...tail.slice(j + 1)]);
          if (sub) return [{ teamA: first, teamB: tail[j] }, ...sub];
        }
        return null;
      };
      const restPairs = solveRest(rest);
      if (!restPairs) return false;
      matchups.push(...restPairs);
      return true;
    };
    let built = tryBuild();
    if (!built) {
      // ripiego: sorteggio senza stesso girone, poi senza vincoli
      const sh = shuffleArr(qualifiedTeams);
      matchups = [];
      for (let i = 0; i < sh.length - 1; i += 2) matchups.push({ teamA: sh[i], teamB: sh[i + 1] });
    }
    matchups = shuffleArr(matchups);
    try {
      const rounds: { round: number, count: number }[] = [];
      let r = 2;
      while (r <= bracketSize) {
        rounds.push({ round: r, count: r / 2 });
        r *= 2;
      }
      const savedRounds: { round: number, matches: any[] }[] = [];
      for (const roundInfo of rounds) {
        const toInsert = Array.from({ length: roundInfo.count }, (_, i) => ({
          tournament_id: tournamentId, team_a_id: null, team_b_id: null,
          score_a: 0, score_b: 0, status: 'scheduled', round: roundInfo.round,
          match_type: 'playoff', is_return_match: false, next_match_id: null,
          position_in_round: i, user_id: user.id
        }));
        const { data: saved } = await supabase.from('matches').insert(toInsert).select();
        if (saved) savedRounds.push({ round: roundInfo.round, matches: saved });
      }
      const reversedRounds = [...savedRounds].reverse();
      for (let i = 0; i < reversedRounds.length - 1; i++) {
        const currentRound = reversedRounds[i];
        const nextRound = reversedRounds[i + 1];
        for (let j = 0; j < currentRound.matches.length; j++) {
          const nextMatch = nextRound.matches[Math.floor(j / 2)];
          await supabase.from('matches').update({ next_match_id: nextMatch.id }).eq('id', currentRound.matches[j].id);
          currentRound.matches[j].next_match_id = nextMatch.id;
        }
      }
      const firstRound = reversedRounds[0];
      for (let i = 0; i < matchups.length; i++) {
        await supabase.from('matches').update({ team_a_id: matchups[i].teamA.id, team_b_id: matchups[i].teamB.id }).eq('id', firstRound.matches[i].id);
        firstRound.matches[i].team_a_id = matchups[i].teamA.id;
        firstRound.matches[i].team_b_id = matchups[i].teamB.id;
      }
      const allPlayoffMatches = savedRounds.flatMap((sr, srIdx) =>
        sr.matches.map((m: any, idx: number) => ({
          id: m.id,
          teamA: srIdx === savedRounds.length - 1 && matchups[idx] ? matchups[idx].teamA : teams.find(t => t.id === m.team_a_id) || null,
          teamB: srIdx === savedRounds.length - 1 && matchups[idx] ? matchups[idx].teamB : teams.find(t => t.id === m.team_b_id) || null,
          scoreA: 0, scoreB: 0, played: false, round: m.round, positionInRound: idx, nextMatchId: m.next_match_id
        }))
      );
      setPlayoffMatches(allPlayoffMatches);
      setPlayoffGenerated(true);
      setActiveTab('finale');
    } catch (error: any) {
      alert('Errore generazione playoff: ' + error.message);
    }
  };

  const updatePlayoffScore = async (matchIdx: number, scoreA: number, scoreB: number, overtimeType?: string, overtimeWinnerId?: string, extraTimeA?: number, extraTimeB?: number) => {
    const match = playoffMatches[matchIdx];
    const totalA = scoreA + (overtimeType === 'extra_time' ? (extraTimeA || 0) : 0);
    const totalB = scoreB + (overtimeType === 'extra_time' ? (extraTimeB || 0) : 0);
    const autoWinnerId = totalA > totalB ? match.teamA?.id : totalB > totalA ? match.teamB?.id : null;
    const finalWinnerId = autoWinnerId || overtimeWinnerId || null;

    await supabase.from('matches').update({
      score_a: totalA, score_b: totalB, status: 'finished',
      ...(overtimeType && { overtime_type: overtimeType }),
      ...(finalWinnerId && { winner_id: finalWinnerId }),
      extra_time_a: overtimeType === 'extra_time' ? (extraTimeA || 0) : 0,
      extra_time_b: overtimeType === 'extra_time' ? (extraTimeB || 0) : 0
    }).eq('id', match.id);

    const updatedMatches = [...playoffMatches];
    updatedMatches[matchIdx] = { ...match, scoreA: totalA, scoreB: totalB, played: true, overtimeType, winnerId: finalWinnerId, extraTimeA: extraTimeA || 0, extraTimeB: extraTimeB || 0 };

    if (match.nextMatchId && finalWinnerId) {
      const winner = finalWinnerId === match.teamA?.id ? match.teamA : match.teamB;
      const nextMatchIndex = updatedMatches.findIndex(m => m.id === match.nextMatchId);
      if (nextMatchIndex !== -1) {
        const isTeamB = match.positionInRound % 2 !== 0;
        const updatedNextMatch = {
          ...updatedMatches[nextMatchIndex],
          teamA: isTeamB ? updatedMatches[nextMatchIndex].teamA : winner,
          teamB: isTeamB ? winner : updatedMatches[nextMatchIndex].teamB,
        };
        updatedMatches[nextMatchIndex] = updatedNextMatch;
        await supabase.from('matches').update({
          team_a_id: isTeamB ? updatedMatches[nextMatchIndex].teamA?.id : finalWinnerId,
          team_b_id: isTeamB ? finalWinnerId : updatedMatches[nextMatchIndex].teamB?.id
        }).eq('id', match.nextMatchId);
      }
    }
    setPlayoffMatches(updatedMatches);
};

  const getScorerStats = () => {
    const stats: Record<string, any> = {};
    allEvents.filter(e => e.type === 'gol').forEach(e => {
      const player = players.find(p => p.id === e.playerId);
      if (!player) return;
      if (!stats[e.playerId]) { const team = teams.find(t => t.id === player.team_id); stats[e.playerId] = { name: player.name, team: team?.name || '', logoUrl: team?.logo_url || '', goals: 0 }; }
      stats[e.playerId].goals++;
    });
    return Object.values(stats).sort((a: any, b: any) => b.goals - a.goals);
  };

  const getAssistStats = () => {
    const stats: Record<string, any> = {};
    allEvents.filter(e => e.type === 'assist').forEach(e => {
      const player = players.find(p => p.id === e.playerId);
      if (!player) return;
      if (!stats[e.playerId]) { const team = teams.find(t => t.id === player.team_id); stats[e.playerId] = { name: player.name, team: team?.name || '', logoUrl: team?.logo_url || '', assists: 0 }; }
      stats[e.playerId].assists++;
    });
    return Object.values(stats).sort((a: any, b: any) => b.assists - a.assists);
  };

  return (
    <div className="min-h-screen bg-slate-50 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex items-center justify-between mb-8">
          <button onClick={onBack} className="flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors">
            <ArrowLeft className="w-5 h-5" /> Torna alla Home
          </button>
          <div className="flex items-center gap-3">
            <Trophy className="w-8 h-8 text-blue-600" />
            <h1 className="text-2xl font-black text-slate-900 uppercase">Configurazione Gironi</h1>
          </div>
          <div className="w-24 flex justify-end">
            {tournamentId && (
              <button
                onClick={() => {
                  const publicUrl = `${window.location.origin}/public/${tournamentId}`;
                  navigator.clipboard.writeText(publicUrl);
                  alert('Link pubblico copiato negli appunti!');
                }}
                className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-2xl font-black text-xs hover:bg-indigo-700 transition-all"
              >
                <Share2 className="w-4 h-4" /> Condividi
              </button>
            )}
          </div>
        </div>

        {groups.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            <div className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200">
              <h2 className="flex items-center gap-2 font-bold mb-4 text-slate-800"><Users className="w-5 h-5 text-blue-500" /> Seleziona Squadre</h2>
              <div className="space-y-2 max-h-[500px] overflow-y-auto">
                {teams.map(team => (
                  <div key={team.id} onClick={() => { if (selectedTeams.find(t => t.id === team.id)) setSelectedTeams(selectedTeams.filter(t => t.id !== team.id)); else setSelectedTeams([...selectedTeams, team]); }}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${selectedTeams.find(t => t.id === team.id) ? 'border-blue-500 bg-blue-50' : 'border-slate-100 hover:border-slate-300'}`}>
                    <span className="font-bold text-sm">{team.name}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="md:col-span-2 space-y-6">
              <div className="bg-blue-600 p-8 rounded-3xl text-white shadow-xl shadow-blue-500/20">
                <h3 className="text-xl font-bold mb-2">Pronto per iniziare?</h3>
                <p className="text-blue-100 mb-6">Hai selezionato {selectedTeams.length} squadre.</p>
                                <div className="flex flex-col gap-4 mb-6">
                  <div className="flex flex-col gap-2">
                    <label className="text-white font-bold text-sm">Nome del torneo:</label>
                    <input
                      type="text"
                      value={tournamentName}
                      onChange={e => setTournamentName(e.target.value)}
                      placeholder="Es. Coppa Master 2026"
                      className="bg-white text-slate-800 font-bold px-4 py-2 rounded-xl outline-none placeholder:text-slate-300"
                    />
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="text-white font-bold text-sm">Logo torneo:</label>
                    <input type="file" accept="image/*" onChange={handleLogoSelect} className="text-xs text-blue-100 file:mr-3 file:px-3 file:py-2 file:rounded-xl file:border-0 file:bg-white file:text-blue-600 file:font-black" />
                    {tournamentLogo && <img src={tournamentLogo} alt="Anteprima logo" className="w-12 h-12 rounded-lg object-cover border border-white/30" />}
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="text-white font-bold text-sm">Numero di gironi:</label>
                    <select value={numGroups} onChange={e => setNumGroups(parseInt(e.target.value))} className="bg-white text-blue-600 font-black px-4 py-2 rounded-xl outline-none">
                      {[2, 3, 4].map(n => <option key={n} value={n}>{n} gironi</option>)}
                    </select>
                  </div>
                  <div className="flex items-center gap-4">
                    <label className="text-white font-bold text-sm">Tipo partite:</label>
                    <select value={matchMode} onChange={e => setMatchMode(e.target.value as 'andata' | 'andata_ritorno')} className="bg-white text-blue-600 font-black px-4 py-2 rounded-xl outline-none">
                      <option value="andata">Solo Andata</option>
                      <option value="andata_ritorno">Andata e Ritorno</option>
                    </select>
                  </div>
                </div>
                                <div className="flex items-center gap-4 mb-4">
                  <label className="text-white font-bold text-sm">Composizione gironi:</label>
                  <select value={groupMode} onChange={e => setGroupMode(e.target.value as 'auto' | 'manual')} className="bg-white text-blue-600 font-black px-4 py-2 rounded-xl outline-none">
                    <option value="auto">Casuale</option>
                    <option value="manual">Manuale</option>
                  </select>
                </div>
                {groupMode === 'manual' && (
                  <div className="bg-white/10 rounded-2xl p-4 mb-6 space-y-2 max-h-[320px] overflow-y-auto">
                    {selectedTeams.length === 0 && (
                      <p className="text-blue-100 text-sm italic">Seleziona prima le squadre dalla lista a sinistra.</p>
                    )}
                    {selectedTeams.map(team => (
                      <div key={team.id} className="flex items-center justify-between gap-3">
                        <span className="text-white font-bold text-sm truncate">{team.name}</span>
                        <select
                          value={manualAssignments[team.id] ?? ''}
                          onChange={e => setManualAssignments({ ...manualAssignments, [team.id]: e.target.value === '' ? undefined as any : parseInt(e.target.value) })}
                          className="bg-white text-blue-600 font-black px-3 py-1.5 rounded-xl outline-none text-sm"
                        >
                          <option value="">Girone...</option>
                          {['A', 'B', 'C', 'D'].slice(0, numGroups).map((g, gi) => (
                            <option key={g} value={gi}>Girone {g}</option>
                          ))}
                        </select>
                      </div>
                    ))}
                    {selectedTeams.length > 0 && !manualValid && (
                      <p className="text-amber-200 text-xs font-bold pt-2">Assegna tutte le squadre: ogni girone deve averne almeno 2.</p>
                    )}
                  </div>
                )}
                <button onClick={createGroups} disabled={selectedTeams.length < 3 || !manualValid} className="bg-white text-blue-600 px-6 py-3 rounded-2xl font-black text-sm uppercase hover:bg-blue-50 disabled:opacity-50 transition-all">
                  {groupMode === 'manual' ? 'Crea Gironi Manuali' : 'Crea Gironi Automatici'}
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-4 flex-wrap">
              <button onClick={() => setGroups([])} className="text-sm font-bold text-slate-400 hover:text-slate-600">← Riconfigura gironi</button>
              <button onClick={() => setIsReplaceOpen(true)} className="text-sm font-bold text-amber-600 hover:text-amber-700">🔄 Sostituisci squadra</button>
              <div className="flex gap-2 bg-white border border-slate-200 p-1 rounded-2xl flex-wrap">
                {(['gironi', 'marcatori', 'assist'] as const).map(tab => (
                  <button key={tab} onClick={() => setActiveTab(tab)}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${activeTab === tab ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-slate-600'}`}>
                    {tab === 'gironi' ? '🏆 Gironi' : tab === 'marcatori' ? '⚽ Marcatori' : '🎯 Assist'}
                  </button>
                ))}
                {(allGroupMatchesPlayed() || playoffGenerated) && (
                  <button onClick={() => setActiveTab('finale')}
                    className={`px-4 py-2 rounded-xl text-xs font-black uppercase transition-all ${activeTab === 'finale' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:text-slate-600'}`}>
                    🏅 Fase Finale
                  </button>
                )}
              </div>
              {allGroupMatchesPlayed() && !playoffGenerated && (
                <button onClick={generatePlayoff} className="bg-indigo-600 text-white px-6 py-2 rounded-2xl font-black text-sm hover:bg-indigo-700 transition-all">
                  🏅 Genera Fase Finale
                </button>
              )}
            </div>

            {activeTab === 'gironi' && groups.map((group, groupIdx) => (
              <div key={group.name} className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden max-w-full">
                <div className="bg-blue-600 px-6 py-4"><h2 className="text-white font-black text-lg">Girone {group.name}</h2></div>
                <div className="grid md:grid-cols-2 gap-6 p-3 sm:p-6">
                  <div className="min-w-0">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">Classifica</h3>
                    <div className="overflow-x-auto" style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y' }}>
                    <table className="text-[11px] w-full" style={{ minWidth: '360px' }}>
                      <thead><tr className="text-[8px] font-black uppercase text-slate-400">
                        <th className="text-left py-2 pr-2 w-[120px]">Squadra</th>
                        <th className="text-center py-2 px-1">PT</th>
                        <th className="text-center py-2 px-1">P</th><th className="text-center py-2 px-1">V</th>
                        <th className="text-center py-2 px-1">N</th><th className="text-center py-2 px-1">S</th>
                        <th className="text-center py-2 px-1">GF</th><th className="text-center py-2 px-1">GS</th>
                        <th className="text-center py-2 px-1">DR</th>
                      </tr></thead>
                      <tbody className="divide-y divide-slate-100">
                        {getGroupStandings(group).map((s: any, i: number) => (
                          <tr key={s.name} className={`hover:bg-slate-50 ${i < 2 ? 'font-bold' : ''}`}>
                            <td className="py-2 pr-2 text-slate-700">
                              <div className="flex items-center gap-1 max-w-[120px]">
                                <span className={`w-2 h-2 rounded-full inline-block flex-shrink-0 ${i < 2 ? 'bg-emerald-500' : i === 2 && groups.length >= 3 ? 'bg-amber-400' : 'bg-transparent'}`}></span>
                                <span className="flex-shrink-0 w-4">{i + 1}.</span>
                                {teams.find(t => t.id === s.id)?.logo_url
                                  ? <img src={teams.find(t => t.id === s.id)?.logo_url} alt="" className="w-4 h-4 rounded object-contain flex-shrink-0" />
                                  : <span className="w-4 h-4 flex-shrink-0"></span>}
                                <span className="truncate">{s.name}</span>
                              </div>
                            </td>
                            <td className="text-center py-2 px-1 font-black text-blue-600">{s.pts}</td>
                            <td className="text-center py-2 px-1">{s.p}</td>
                            <td className="text-center py-2 px-1 text-emerald-600">{s.w}</td>
                            <td className="text-center py-2 px-1 text-slate-400">{s.d}</td>
                            <td className="text-center py-2 px-1 text-red-400">{s.l}</td>
                            <td className="text-center py-2 px-1">{s.gf}</td>
                            <td className="text-center py-2 px-1">{s.ga}</td>
                            <td className="text-center py-2 px-1">{s.gf - s.ga}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </div>
                    <div className="mt-3 flex gap-3 text-[10px] font-bold text-slate-400">
                      <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-emerald-500 inline-block"></span> Qualificati</span>
                      {groups.length >= 3 && <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-400 inline-block"></span> Possibile terza</span>}
                    </div>
                  </div>
                  <div className="min-w-0">
  <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 mb-3">Partite</h3>
  <div className="space-y-4">
    {(() => {
      const andataMatches = group.matches.filter((m: any) => !m.isReturn);
      const ritornoMatches = group.matches.filter((m: any) => m.isReturn);
      const n = group.teams.length;
      
      // Genera calendario round-robin
      const teamList = [...group.teams];
      if (teamList.length % 2 !== 0) teamList.push(null);
      const numTeams = teamList.length;
      const rotGiornate: any[][] = [];
      const tl = [...teamList];
      for (let round = 0; round < numTeams - 1; round++) {
        const gMatches: any[] = [];
        for (let i = 0; i < numTeams / 2; i++) {
          if (tl[i] && tl[numTeams - 1 - i]) {
            gMatches.push({ homeId: tl[i].id, awayId: tl[numTeams - 1 - i].id });
          }
        }
        rotGiornate.push(gMatches);
        tl.splice(1, 0, tl.pop()!);
      }
      const andataRounds = [...new Set(andataMatches.map((m: any) => m.giornata))].sort((a: any, b: any) => a - b);
      const giornate: any[][] = andataRounds.length > 1
        ? andataRounds.map((r: any) => andataMatches.filter((m: any) => m.giornata === r).map((m: any) => ({ homeId: m.teamA?.id, awayId: m.teamB?.id })))
        : rotGiornate;

      return (
        <>
          {giornate.map((giornata, gIdx) => {
            const giornataMatches = andataMatches.filter((m: any) =>
              giornata.some((g: any) =>
                (g.homeId === m.teamA?.id && g.awayId === m.teamB?.id) ||
                (g.homeId === m.teamB?.id && g.awayId === m.teamA?.id)
              )
            );
            if (giornataMatches.length === 0) return null;
            return (
              <div key={`andata-${gIdx}`}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-blue-500">
                    Giornata {gIdx + 1}
                  </span>
                  <div className="h-px bg-slate-100 flex-1" />
                </div>
                <div className="space-y-2">
                  {giornataMatches.map((match: any) => {
                    const matchIdx = group.matches.findIndex((m: any) => m.id === match.id);
                    return (
                      <div key={matchIdx} className="flex items-center gap-2 p-2 bg-slate-50 rounded-xl">
                        <span className="text-xs font-bold text-slate-600 flex-1 text-right truncate">{match.teamA?.name}</span>
                        <input type="number" min="0" className="w-10 h-8 text-center text-sm font-black bg-white rounded-lg border border-slate-200 outline-none" value={match.scoreA} onChange={e => updateScore(groupIdx, matchIdx, parseInt(e.target.value) || 0, match.scoreB)} />
                        <span className="text-[10px] font-black text-slate-300">VS</span>
                        <input type="number" min="0" className="w-10 h-8 text-center text-sm font-black bg-white rounded-lg border border-slate-200 outline-none" value={match.scoreB} onChange={e => updateScore(groupIdx, matchIdx, match.scoreA, parseInt(e.target.value) || 0)} />
                        <span className="text-xs font-bold text-slate-600 flex-1 truncate">{match.teamB?.name}</span>
<span className="w-8 flex-shrink-0 text-center">
  {match.forfeit && <span className="text-[8px] font-black px-1 py-0.5 rounded bg-amber-100 text-amber-700">TAV.</span>}
</span>
                        <button onClick={() => openMatchReport(match)} className="text-[9px] font-black uppercase text-blue-600 bg-blue-50 px-1.5 py-1 rounded-full hover:bg-blue-100 flex-shrink-0">R</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {ritornoMatches.length > 0 && giornate.map((giornata, gIdx) => {
            const giornataMatches = ritornoMatches.filter((m: any) =>
              giornata.some((g: any) =>
                (g.homeId === m.teamA?.id && g.awayId === m.teamB?.id) ||
                (g.homeId === m.teamB?.id && g.awayId === m.teamA?.id)
              )
            );
            if (giornataMatches.length === 0) return null;
            return (
              <div key={`ritorno-${gIdx}`}>
                <div className="flex items-center gap-2 mb-2">
                  <span className="text-[10px] font-black uppercase tracking-widest text-indigo-500">
                    Giornata {giornate.length + gIdx + 1} <span className="text-slate-300">(Ritorno)</span>
                  </span>
                  <div className="h-px bg-slate-100 flex-1" />
                </div>
                <div className="space-y-2">
                  {giornataMatches.map((match: any) => {
                    const matchIdx = group.matches.findIndex((m: any) => m.id === match.id);
                    return (
                      <div key={matchIdx} className="flex items-center gap-2 p-2 bg-slate-50 rounded-xl">
                        <span className="text-xs font-bold text-slate-600 flex-1 text-right truncate">{match.teamA?.name}</span>
                        <input type="number" min="0" className="w-10 h-8 text-center text-sm font-black bg-white rounded-lg border border-slate-200 outline-none" value={match.scoreA} onChange={e => updateScore(groupIdx, matchIdx, parseInt(e.target.value) || 0, match.scoreB)} />
                        <span className="text-[10px] font-black text-slate-300">VS</span>
                        <input type="number" min="0" className="w-10 h-8 text-center text-sm font-black bg-white rounded-lg border border-slate-200 outline-none" value={match.scoreB} onChange={e => updateScore(groupIdx, matchIdx, match.scoreA, parseInt(e.target.value) || 0)} />
                        <span className="text-xs font-bold text-slate-600 flex-1 truncate">{match.teamB?.name}</span>
<span className="w-8 flex-shrink-0 text-center">
  {match.forfeit && <span className="text-[8px] font-black px-1 py-0.5 rounded bg-amber-100 text-amber-700">TAV.</span>}
</span>
                        <button onClick={() => openMatchReport(match)} className="text-[9px] font-black uppercase text-blue-600 bg-blue-50 px-1.5 py-1 rounded-full hover:bg-blue-100 flex-shrink-0">R</button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </>
      );
   })()}
  </div>
</div>
                </div>
              </div>
            ))}

            {activeTab === 'finale' && (
              <div className="space-y-6">
                {!playoffGenerated ? (
                  <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center">
                    <p className="text-slate-400 italic">Completa tutte le partite dei gironi per generare la fase finale.</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto pb-8">
                    <div className="flex gap-12 min-w-max p-4">
                      {(() => {
                        const rounds = [...new Set(playoffMatches.map(m => m.round))].sort((a, b) => b - a);
                        return rounds.map(roundSize => {
                          const roundMatches = playoffMatches.filter(m => m.round === roundSize).sort((a, b) => a.positionInRound - b.positionInRound);
                          const roundLabel = roundSize === 2 ? 'Finale' : roundSize === 4 ? 'Semifinali' : roundSize === 8 ? 'Quarti' : roundSize === 16 ? 'Ottavi' : `Turno ${roundSize}`;
                          return (
                            <div key={roundSize} className="flex flex-col">
                              <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400 text-center mb-6">{roundLabel}</h3>
                              <div className="flex flex-col justify-around flex-1 gap-8">
                                {roundMatches.map((match) => {
                                  const matchIdx = playoffMatches.findIndex(m => m.id === match.id);
                                  return (
                                    <div key={match.id} className="bg-white rounded-2xl shadow-sm border border-slate-200 w-64 overflow-hidden hover:border-indigo-300 transition-all">
                                      <div className={`flex items-center justify-between px-4 py-3 ${match.played && match.scoreA > match.scoreB ? 'bg-indigo-50' : ''}`}>
                                        <span className={`text-sm font-bold truncate flex-1 ${match.played && match.scoreA > match.scoreB ? 'text-indigo-600' : 'text-slate-700'}`}>{match.teamA?.logo_url && <img src={match.teamA.logo_url} alt="" className="inline w-5 h-5 rounded object-contain mr-1.5 align-middle" />}{match.teamA?.name || '---'}</span>
                                        <input type="number" min="0" className="w-10 h-8 text-center text-sm font-black bg-white rounded-lg border border-slate-200 outline-none ml-2" value={match.scoreA} onChange={e => updatePlayoffScore(matchIdx, parseInt(e.target.value) || 0, match.scoreB)} />
                                      </div>
                                      <div className="h-px bg-slate-100" />
                                      <div className={`flex items-center justify-between px-4 py-3 ${match.played && match.scoreB > match.scoreA ? 'bg-indigo-50' : ''}`}>
                                        <span className={`text-sm font-bold truncate flex-1 ${match.played && match.scoreB > match.scoreA ? 'text-indigo-600' : 'text-slate-700'}`}>{match.teamB?.logo_url && <img src={match.teamB.logo_url} alt="" className="inline w-5 h-5 rounded object-contain mr-1.5 align-middle" />}{match.teamB?.name || '---'}</span>
                                        <input type="number" min="0" className="w-10 h-8 text-center text-sm font-black bg-white rounded-lg border border-slate-200 outline-none ml-2" value={match.scoreB} onChange={e => updatePlayoffScore(matchIdx, match.scoreA, parseInt(e.target.value) || 0)} />
                                      </div>
                                      <div className="px-4 py-2 bg-slate-50 border-t border-slate-100 flex justify-center">
                                        {match.forfeit && <span className="text-[8px] font-black px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-700 mr-2">TAV.</span>}
<button onClick={() => openMatchReport(match)} className="text-[10px] font-black uppercase tracking-widest text-indigo-600 hover:text-indigo-800 transition-colors">Referto Marcatori</button>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        });
                      })()}
                    </div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'marcatori' && (
              <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="bg-blue-600 px-6 py-4"><h2 className="text-white font-black text-lg">⚽ Classifica Marcatori</h2></div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-400 border-b border-slate-100">
                    <tr><th className="px-4 py-4">Pos</th><th className="px-4 py-4">Giocatore</th><th className="px-4 py-4">Squadra</th><th className="px-4 py-4 text-center">Gol</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {getScorerStats().length === 0 && <tr><td colSpan={4} className="px-4 py-12 text-center text-slate-400 italic">Nessun marcatore registrato.</td></tr>}
                    {getScorerStats().map((s: any, i: number) => (
                      <tr key={s.name} className="hover:bg-slate-50">
                        <td className="px-4 py-4 font-black text-slate-300">{i + 1}</td>
                        <td className="px-4 py-4 font-bold text-slate-700">{s.name}</td>
                        <td className="px-4 py-4 text-slate-400">
                          <div className="flex items-center gap-2">
                            {s.logoUrl && <img src={s.logoUrl} alt="" className="w-5 h-5 rounded object-contain flex-shrink-0" />}
                            <span>{s.team}</span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-center font-black text-blue-600">{s.goals}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {activeTab === 'assist' && (
              <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="bg-blue-600 px-6 py-4"><h2 className="text-white font-black text-lg">🎯 Classifica Assist</h2></div>
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-[10px] font-black uppercase tracking-widest text-slate-400 border-b border-slate-100">
                    <tr><th className="px-4 py-4">Pos</th><th className="px-4 py-4">Giocatore</th><th className="px-4 py-4">Squadra</th><th className="px-4 py-4 text-center">Assist</th></tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {getAssistStats().length === 0 && <tr><td colSpan={4} className="px-4 py-12 text-center text-slate-400 italic">Nessun assist registrato.</td></tr>}
                    {getAssistStats().map((s: any, i: number) => (
                      <tr key={s.name} className="hover:bg-slate-50">
                        <td className="px-4 py-4 font-black text-slate-300">{i + 1}</td>
                        <td className="px-4 py-4 font-bold text-slate-700">{s.name}</td>
                        <td className="px-4 py-4 text-slate-400">
                          <div className="flex items-center gap-2">
                            {s.logoUrl && <img src={s.logoUrl} alt="" className="w-5 h-5 rounded object-contain flex-shrink-0" />}
                            <span>{s.team}</span>
                          </div>
                        </td>
                        <td className="px-4 py-4 text-center font-black text-blue-600">{s.assists}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

            {isReplaceOpen && (
        <div className="fixed inset-0 z-[200] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-md rounded-3xl p-6 shadow-2xl space-y-5">
            <h2 className="text-lg font-black text-slate-900">Sostituisci Squadra</h2>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Squadra da sostituire</label>
              <select className="w-full p-3 bg-slate-50 rounded-2xl border border-slate-200 outline-none font-bold text-sm" value={replaceOldId} onChange={e => setReplaceOldId(e.target.value)}>
                <option value="">Scegli...</option>
                {groups.flatMap(g => g.teams.map((t: any) => <option key={t.id} value={t.id}>{t.name} (Girone {g.name})</option>))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="text-[10px] font-black uppercase tracking-widest text-slate-400">Nuova squadra</label>
              <select className="w-full p-3 bg-slate-50 rounded-2xl border border-slate-200 outline-none font-bold text-sm" value={replaceNewId} onChange={e => setReplaceNewId(e.target.value)}>
                <option value="">Scegli...</option>
                {teams.filter(t => !groups.some(g => g.teams.some((gt: any) => gt.id === t.id))).map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setIsReplaceOpen(false)} className="flex-1 py-3 rounded-2xl font-black text-sm text-slate-400 bg-slate-100">Annulla</button>
              <button disabled={!replaceOldId || !replaceNewId} onClick={replaceTeam} className="flex-1 bg-indigo-600 text-white py-3 rounded-2xl font-black text-sm disabled:opacity-50">Sostituisci</button>
            </div>
          </div>
        </div>
      )}

      {selectedMatch && (
        <div className="fixed inset-0 z-[100] bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="p-6 bg-slate-900 text-white">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xs font-black uppercase tracking-widest text-slate-400">Referto Partita</h2>
                <button onClick={() => setSelectedMatch(null)} className="bg-white/10 p-2 rounded-full hover:bg-white/20"><X className="w-5 h-5" /></button>
              </div>
              <div className="flex items-center justify-center gap-8">
                <div className="flex-1 text-right font-black text-lg">{selectedMatch.teamA?.name}</div>
                <div className="flex gap-4 items-center">
                  <input type="number" min="0" value={selectedMatch.scoreA} onChange={e => changeReportScore(parseInt(e.target.value) || 0, selectedMatch.scoreB)} className="w-16 h-16 text-center text-3xl font-black bg-white/10 rounded-2xl border border-white/20 outline-none focus:ring-2 focus:ring-indigo-500" />
                  <span className="text-white/20 font-black">VS</span>
                  <input type="number" min="0" value={selectedMatch.scoreB} onChange={e => changeReportScore(selectedMatch.scoreA, parseInt(e.target.value) || 0)} className="w-16 h-16 text-center text-3xl font-black bg-white/10 rounded-2xl border border-white/20 outline-none focus:ring-2 focus:ring-indigo-500" />
                </div>
                <div className="flex-1 font-black text-lg">{selectedMatch.teamB?.name}</div>
              </div>
            </div>
            <div className="px-6 pt-4 flex justify-between gap-4">
  <label className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-slate-500 cursor-pointer">
    <input type="checkbox" checked={selectedMatch.forfeit === 'home'} onChange={() => toggleForfeit('home')} className="w-4 h-4 accent-amber-500" />
    Tav. casa
  </label>
  <label className="flex items-center gap-2 text-[10px] font-black uppercase tracking-wider text-slate-500 cursor-pointer">
    <input type="checkbox" checked={selectedMatch.forfeit === 'away'} onChange={() => toggleForfeit('away')} className="w-4 h-4 accent-amber-500" />
    Tav. ospite
  </label>
</div>
{typeof selectedMatch.round !== 'undefined' && selectedMatch.teamA && selectedMatch.teamB && selectedMatch.scoreA === selectedMatch.scoreB && (
  <div className="m-6 mb-0 p-4 bg-indigo-50 border border-indigo-100 rounded-2xl space-y-3">
    <p className="text-indigo-700 text-xs font-black uppercase tracking-widest">Pareggio — Come si decide?</p>
    <div className="flex gap-2">
      <button type="button" onClick={() => { setOvertimeType('extra_time'); setExtraTimeA(0); setExtraTimeB(0); setOvertimeWinnerId(''); }}
        className={`flex-1 py-2 rounded-xl text-xs font-black border transition-all ${overtimeType === 'extra_time' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-indigo-600 border-indigo-200'}`}>
        ⏱ Supplementari</button>
      <button type="button" onClick={() => { setOvertimeType('penalties'); setExtraTimeA(0); setExtraTimeB(0); }}
        className={`flex-1 py-2 rounded-xl text-xs font-black border transition-all ${overtimeType === 'penalties' ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-indigo-600 border-indigo-200'}`}>
        🥅 Rigori</button>
    </div>

    {overtimeType === 'extra_time' && (
      <div className="space-y-3">
        <p className="text-indigo-600 text-[10px] font-black uppercase tracking-widest">Gol supplementari</p>
        <div className="flex gap-4">
          <div className="flex-1 text-center space-y-1">
            <p className="text-[10px] text-slate-500 font-bold truncate">{selectedMatch.teamA?.name}</p>
            <div className="flex items-center justify-center gap-2">
              <button type="button" onClick={() => setExtraTimeA(Math.max(0, extraTimeA - 1))} className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-black text-slate-600">-</button>
              <span className="w-8 text-center font-black text-lg text-slate-900">{extraTimeA}</span>
              <button type="button" onClick={() => setExtraTimeA(extraTimeA + 1)} className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-black text-slate-600">+</button>
            </div>
          </div>
          <div className="flex-1 text-center space-y-1">
            <p className="text-[10px] text-slate-500 font-bold truncate">{selectedMatch.teamB?.name}</p>
            <div className="flex items-center justify-center gap-2">
              <button type="button" onClick={() => setExtraTimeB(Math.max(0, extraTimeB - 1))} className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-black text-slate-600">-</button>
              <span className="w-8 text-center font-black text-lg text-slate-900">{extraTimeB}</span>
              <button type="button" onClick={() => setExtraTimeB(extraTimeB + 1)} className="w-7 h-7 rounded-lg bg-white border border-slate-200 font-black text-slate-600">+</button>
            </div>
          </div>
        </div>
        {extraTimeA === extraTimeB && (
          <div className="space-y-2">
            <p className="text-amber-600 text-[10px] font-bold">⚠️ Parità anche ai supplementari — chi passa?</p>
            <div className="flex gap-2">
              <button type="button" onClick={() => setOvertimeWinnerId(selectedMatch.teamA?.id)}
                className={`flex-1 py-2 rounded-xl text-xs font-black border transition-all ${overtimeWinnerId === selectedMatch.teamA?.id ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-slate-600 border-slate-200'}`}>
                {selectedMatch.teamA?.name}</button>
              <button type="button" onClick={() => setOvertimeWinnerId(selectedMatch.teamB?.id)}
                className={`flex-1 py-2 rounded-xl text-xs font-black border transition-all ${overtimeWinnerId === selectedMatch.teamB?.id ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-slate-600 border-slate-200'}`}>
                {selectedMatch.teamB?.name}</button>
            </div>
          </div>
        )}
      </div>
    )}

    {overtimeType === 'penalties' && (
      <div>
        <p className="text-indigo-600 text-[10px] font-black uppercase tracking-widest mb-2">Chi passa il turno?</p>
        <div className="flex gap-2">
          <button type="button" onClick={() => setOvertimeWinnerId(selectedMatch.teamA?.id)}
            className={`flex-1 py-2 rounded-xl text-xs font-black border transition-all ${overtimeWinnerId === selectedMatch.teamA?.id ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-slate-600 border-slate-200'}`}>
            {selectedMatch.teamA?.name}</button>
          <button type="button" onClick={() => setOvertimeWinnerId(selectedMatch.teamB?.id)}
            className={`flex-1 py-2 rounded-xl text-xs font-black border transition-all ${overtimeWinnerId === selectedMatch.teamB?.id ? 'bg-emerald-500 text-white border-emerald-500' : 'bg-white text-slate-600 border-slate-200'}`}>
            {selectedMatch.teamB?.name}</button>
        </div>
      </div>
    )}

    <button
      type="button"
      onClick={() => {
        const matchIdx = playoffMatches.findIndex(m => m.id === selectedMatch.id);
        updatePlayoffScore(matchIdx, selectedMatch.scoreA, selectedMatch.scoreB, overtimeType, overtimeWinnerId, extraTimeA, extraTimeB);
      }}
      disabled={!overtimeType || (overtimeType === 'penalties' && !overtimeWinnerId) || (overtimeType === 'extra_time' && extraTimeA === extraTimeB && !overtimeWinnerId)}
      className="w-full bg-indigo-600 text-white py-2.5 rounded-xl font-black text-xs disabled:opacity-40 disabled:cursor-not-allowed"
    >
      Salva Esito
    </button>
  </div>
)}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid md:grid-cols-2 gap-6">
                {[selectedMatch.teamA, selectedMatch.teamB].map((team: any) => (
                  <div key={team?.id} className="space-y-3">
                    <h3 className="text-[10px] font-black uppercase tracking-widest text-slate-400">{team?.name}</h3>
                    {players.filter(p => p.team_id === team?.id).sort((a: any, b: any) => a.name.localeCompare(b.name, 'it')).map(player => {
                      const pEvents = matchEvents.filter(e => e.playerId === player.id);
                      const goals = pEvents.filter(e => e.type === 'gol');
                      const assists = pEvents.filter(e => e.type === 'assist');
                      return (
                        <div key={player.id} className="p-3 bg-slate-50 rounded-2xl flex items-center justify-between">
                          <div className="flex-1">
                            <div className="text-sm font-bold text-slate-800">{player.name}</div>
                            <div className="flex gap-1 mt-1 flex-wrap">
                              {goals.map((g: any) => <button key={g.id} onClick={() => removeEvent(g.id)} className="w-5 h-5 bg-emerald-100 text-emerald-600 rounded-md flex items-center justify-center text-[8px] font-black hover:bg-red-100 hover:text-red-600">G</button>)}
                              {assists.map((a: any) => <button key={a.id} onClick={() => removeEvent(a.id)} className="w-5 h-5 bg-blue-100 text-blue-600 rounded-md flex items-center justify-center text-[8px] font-black hover:bg-red-100 hover:text-red-600">A</button>)}
                            </div>
                          </div>
                          <div className="flex gap-1">
                            <button onClick={() => addEvent(player.id, 'gol')} className="p-2 bg-white text-slate-400 rounded-lg hover:bg-emerald-50 hover:text-emerald-600 transition-all"><Trophy className="w-3.5 h-3.5" /></button>
                            <button onClick={() => addEvent(player.id, 'assist')} className="p-2 bg-white text-slate-400 rounded-lg hover:bg-blue-50 hover:text-blue-600 transition-all"><Award className="w-3.5 h-3.5" /></button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
            <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-between items-center">
              <button
                onClick={() => { if (window.confirm('Sei sicuro di voler resettare il risultato e tutti i marcatori?')) resetMatch(selectedMatch); }}
                className="flex items-center gap-2 px-4 py-2 text-red-500 hover:bg-red-50 rounded-xl text-xs font-bold transition-all"
              >
                <X className="w-3.5 h-3.5" /> Resetta Risultato
              </button>
              <button onClick={() => setSelectedMatch(null)} className="bg-blue-600 text-white px-8 py-3 rounded-2xl font-black text-sm hover:bg-blue-700 transition-all">Chiudi</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
