import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from "expo-audio";
import { Paths } from "expo-file-system";
import { useEffect, useMemo, useRef, useState } from "react";
import { Alert, AppState, FlatList, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import type { Colours } from "../App";
import { archive, type Reminder, type Snapshot } from "./archive";
import type { Status } from "./engine";
import type { Clip, Task } from "./library";
import { install, installed, renderAudio, transcribe } from "./media";
import { openQueue } from "./queue";
import type { Saved } from "./settings";

const clock = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const date = (ms: number) => new Date(ms).toLocaleDateString([], { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const length = (seconds: number) => Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
const message = (e: unknown) => e instanceof Error ? e.message : String(e);
const failed = (e: unknown) => Alert.alert("Limitful", message(e));
type Local = Awaited<ReturnType<typeof openQueue>>;
type Tab = "Lifelog" | "Reminders" | "Archive" | "Ask";

function Player({ clip, c }: { clip: Clip; c: Colours }) {
  const player = useAudioPlayer();
  const state = useAudioPlayerStatus(player);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    let file: Awaited<ReturnType<typeof renderAudio>> | undefined;
    (async () => {
      await setAudioModeAsync({ playsInSilentMode: true });
      file = await renderAudio(clip.id, "play");
      if (active) player.replace({ uri: file.uri });
      else if (file.exists) file.delete();
    })().catch(e => setError(message(e)));
    return () => {
      active = false;
      if (file?.exists) file.delete();
    };
  }, [clip.id, player]);
  const jump = (seconds: number) => player.seekTo(Math.min(state.duration, Math.max(0, seconds))).catch(failed);
  if (error) return <Text style={{ color: c.bad }}>{error}</Text>;
  return <View style={{ padding: 18, borderRadius: 18, backgroundColor: c.panel, gap: 10 }}>
    <View style={{ height: 5, borderRadius: 4, backgroundColor: c.line }}>
      <View style={{ height: 5, borderRadius: 4, backgroundColor: c.accent, width: state.duration ? (100 * state.currentTime / state.duration + "%") as `${number}%` : 0 }} />
    </View>
    <Text style={{ color: c.muted }}>{length(state.currentTime)} / {length(state.duration || clip.duration / 1000)}</Text>
    <View style={{ flexDirection: "row", justifyContent: "space-around", alignItems: "center" }}>
      <Pressable accessibilityRole="button" disabled={!state.isLoaded} onPress={() => jump(state.currentTime - 10)} hitSlop={12}><Text style={{ color: c.accent }}>−10 s</Text></Pressable>
      <Pressable accessibilityRole="button" disabled={!state.isLoaded} onPress={async () => {
        if (state.playing) return player.pause();
        if (state.currentTime >= state.duration - 0.05) await jump(0);
        player.play();
      }} style={{ backgroundColor: c.accent, borderRadius: 25, paddingVertical: 13, paddingHorizontal: 26 }}>
        <Text style={{ color: c.onAccent, fontWeight: "700" }}>{!state.isLoaded ? "Loading…" : state.playing ? "Pause" : "Play"}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" disabled={!state.isLoaded} onPress={() => jump(state.currentTime + 10)} hitSlop={12}><Text style={{ color: c.accent }}>+10 s</Text></Pressable>
    </View>
  </View>;
}

type Props = { colours: Colours; saved: Saved; change(next: Saved): void; status: Status | null; settings(): void; web(): void };

export function Lifelog({ colours: c, saved, change, status, settings, web }: Props) {
  const [local, setLocal] = useState<Local>();
  const [tab, setTab] = useState<Tab>("Lifelog");
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(50);
  const [clips, setClips] = useState<Clip[]>([]);
  const [selected, select] = useState<Clip>();
  const [title, setTitle] = useState("");
  const [tasks, setTasks] = useState<Task[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [days, setDays] = useState<{ day: string }[]>([]);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [day, setDay] = useState("");
  const [answer, setAnswer] = useState<Awaited<ReturnType<ReturnType<typeof archive>["ask"]>>>();
  const [asking, setAsking] = useState(false);
  const [notice, setNotice] = useState("");
  const [speech, setSpeech] = useState("");
  const [refresh, reload] = useState(0);
  const [pass, sync] = useState(0);
  const [version, update] = useState(0);
  const redraw = () => reload(n => n + 1);
  const again = () => sync(n => n + 1);
  const linked = useMemo(() => local && saved.token ? archive(local.db, saved.address, saved.token) : null,
    [local, saved.address, saved.token]);
  const tabs: Tab[] = saved.token ? ["Lifelog", "Reminders", "Archive", "Ask"] : ["Lifelog", "Reminders"];

  useEffect(() => {
    openQueue().then(setLocal).catch(failed);
    const sub = AppState.addEventListener("change", state => { if (state === "active") again(); });
    const timer = setInterval(() => { if (AppState.currentState === "active") again(); }, 60000);
    return () => { sub.remove(); clearInterval(timer); };
  }, []);
  useEffect(() => {
    if (status?.received && status.received % 25 === 0) redraw();
  }, [status?.received]);
  useEffect(() => {
    if (!linked) {
      setDays([]); setReminders([]); setSnapshot(undefined); setAnswer(undefined); setDay(""); setNotice("");
      if (tab === "Archive" || tab === "Ask") setTab("Lifelog");
      return;
    }
    let active = true;
    linked.refresh(() => active).then(async () => {
      if (active && saved.restore && local) {
        await linked.restore(local.restore, () => active && AppState.currentState === "active" && Paths.availableDiskSpace > 1024 ** 3);
      }
      if (active) setNotice("");
    }).catch(e => { if (active) setNotice("Showing saved data. " + message(e)); })
      .finally(() => { if (active) update(v => v + 1); });
    return () => { active = false; };
  }, [linked, pass, saved.restore]);
  useEffect(() => {
    if (!local) return;
    let active = true;
    (async () => {
      const rows = await local.library.clips(tab === "Lifelog" ? query.trim() : "", limit);
      if (!active) return;
      setClips(rows);
      select(prev => rows.find(row => row.id === prev?.id) ?? prev);
      const list = await local.library.tasks();
      if (active) setTasks(list);
      if (!linked) return;
      const [dates, items, details] = await Promise.all([
        linked.days(tab === "Archive" ? query.trim() : ""), linked.reminders(), day ? linked.day(day) : null,
      ]);
      if (active) { setDays(dates); setReminders(items); setSnapshot(details ?? undefined); }
    })().catch(failed);
    return () => { active = false; };
  }, [local, linked, refresh, version, tab, query, limit, day, status?.lastSyncMs, pass]);

  const running = useRef(false);
  const enabled = useRef(saved.speech);
  useEffect(() => {
    enabled.current = saved.speech;
    return () => { enabled.current = false; };
  }, [saved.speech]);
  useEffect(() => {
    if (!saved.speech || running.current || !installed()) return;
    running.current = true;
    setSpeech("Transcribing on this phone…");
    transcribe(() => enabled.current, redraw).then(() => setSpeech("")).catch(e => setSpeech(message(e)))
      .finally(() => { running.current = false; });
  }, [saved.speech, status?.lastSyncMs, pass, version]);

  const action = (label: string, press: () => unknown, disabled = false) => (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={() => Promise.resolve(press()).catch(failed)}
      style={({ pressed }) => ({ opacity: pressed || disabled ? 0.5 : 1, justifyContent: "center", minHeight: 44 })}>
      <Text style={{ color: c.accent, fontSize: 16, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
  const body = { fontSize: 16, lineHeight: 24, color: c.ink };
  const small = { fontSize: 14, lineHeight: 20, color: c.muted };
  const card = { padding: 16, borderRadius: 16, gap: 6, backgroundColor: c.panel };
  const heading = { fontWeight: "700" as const, fontSize: 19, color: c.ink };
  const input = { ...body, borderRadius: 12, backgroundColor: c.panel, padding: 13 };
  const field = (placeholder: string) => <TextInput value={query} onChangeText={q => { setQuery(q); setLimit(50); }}
    placeholder={placeholder} accessibilityLabel={placeholder} placeholderTextColor={c.muted} style={input} />;
  const speechButton = <>
    {speech ? <Text style={small}>{speech}</Text> : null}
    {action(saved.speech && installed() ? "Pause transcription" : "Enable offline transcription · 78 MB", async () => {
      if (saved.speech && installed()) return change({ ...saved, speech: false });
      setSpeech("Downloading Whisper Tiny…");
      try { if (!installed()) await install(); change({ ...saved, speech: true }); again(); }
      finally { setSpeech(""); }
    }, speech === "Downloading Whisper Tiny…")}
  </>;
  const selectedView = selected || day;
  const show = (next: Tab) => { setTab(next); select(undefined); setDay(""); setQuery(""); setLimit(50); };
  return <View style={{ flex: 1, paddingHorizontal: 18 }}>
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 10 }}>
      {selectedView ? action("‹  " + tab, () => { select(undefined); setDay(""); }) :
        <Text style={{ color: c.ink, fontWeight: "800", fontSize: 31, letterSpacing: -1 }}>{tab}</Text>}
      {action("Pendant", settings)}
    </View>
    {!selectedView && <View style={{ flexDirection: "row", gap: 16, marginBottom: 14 }}>
      {tabs.map(t => <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: t === tab }}
        onPress={() => show(t)} style={{ paddingVertical: 10, borderBottomWidth: 2, borderColor: t === tab ? c.accent : "transparent" }}>
        <Text style={{ color: t === tab ? c.accent : c.muted, fontWeight: "600" }}>{t}</Text>
      </Pressable>)}
    </View>}
    {notice && tab !== "Lifelog" ? <Text style={small}>{notice}</Text> : null}
    {selected ? <ScrollView contentContainerStyle={{ gap: 14, paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
      <Text style={small}>{date(selected.start)}  ·  {clock(selected.start)}</Text>
      <TextInput style={[input, heading]} placeholder="Name this recording" maxLength={160} accessibilityLabel="Recording name"
        placeholderTextColor={c.muted} value={title} onChangeText={setTitle} />
      {title !== selected.title && action("Save name", async () => { await local!.library.rename(selected.id, title); redraw(); })}
      <Player key={selected.id} clip={selected} c={c} />
      <Text style={heading}>Transcript</Text>
      <Text selectable style={body}>{selected.transcript ?? (saved.speech ? "Waiting for transcription." : "Enable transcription to read this recording.")}</Text>
      {speechButton}
      {action("Delete recording from phone", () => Alert.alert("Delete this recording?",
        "Audio and transcript will be removed from this phone, skipped on future downloads and may be cleared from the pendant. This may be your only copy. Computer copies and uploads already in progress are unaffected.", [
          { text: "Cancel", style: "cancel" },
          { text: "Delete", style: "destructive", onPress: () => {
            local!.library.erase(selected.id).then(() => { select(undefined); redraw(); }).catch(failed);
          } },
        ]))}
    </ScrollView> : tab === "Lifelog" ? <>
      {field("Search recordings and transcripts")}
      <FlatList data={clips} keyExtractor={clip => String(clip.id)} contentContainerStyle={{ paddingVertical: 14, gap: 10 }}
        ListHeaderComponent={<View style={{ gap: 4 }}>
          {!clips.length && !query && <View style={card}>
            <Text style={heading}>Ready for your first recording</Text>
            <Text style={body}>Keep your pendant nearby. Audio appears here as it syncs, even when you’re offline.</Text>
            <Text style={small}>{saved.token ? "Computer backup connected." : "No computer backup. You can connect one under Pendant."}</Text>
          </View>}
          {speechButton}
        </View>}
        ListEmptyComponent={query ? <Text style={small}>No recordings match this search.</Text> : undefined}
        ListFooterComponent={clips.length === limit ? action("Show earlier recordings", () => setLimit(limit + 50)) : undefined}
        renderItem={({ item, index }) => <View style={{ gap: 8 }}>
          {(!index || date(item.start) !== date(clips[index-1].start)) && <Text style={[small, { fontWeight: "600" }]}>{date(item.start)}</Text>}
          <Pressable accessibilityRole="button" style={card} onPress={() => { setTitle(item.title); select(item); }}>
            <Text style={small}>{item.title ? clock(item.start) + "  ·  " : ""}{length(item.duration / 1000)}</Text>
            <Text style={heading} numberOfLines={1}>{item.title || "Recording at " + clock(item.start)}</Text>
            <Text style={small} numberOfLines={3}>{item.transcript === null ? "Listen offline" : item.transcript || "No speech detected"}</Text>
          </Pressable>
        </View>} />
    </> : <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 30 }} keyboardShouldPersistTaps="handled">
      {tab === "Reminders" ? <>
        {field("New reminder on this phone")}
        {action("Add reminder", async () => { await local!.library.add(query); setQuery(""); redraw(); }, !local || !query.trim())}
        {tasks.map(item => <View key={item.id} style={card}>
          {action((item.done ? "✓  " : "○  ") + item.text, async () => { await local!.library.toggle(item.id); redraw(); })}
          {!!item.done && action("Remove", async () => { await local!.library.remove(item.id); redraw(); })}
        </View>)}
        {linked && <Text style={heading}>From your computer</Text>}
        {linked && reminders.map(item => <View key={item.id} style={card}>
          <Text style={small}>{item.from}</Text>
          {action((item.status === "done" ? "✓  " : "○  ") + item.text, async () => { await linked.toggle(item); redraw(); again(); })}
        </View>)}
      </> : tab === "Ask" && linked ? <>
        <Text style={small}>Ask uses the model configured on your computer and the recordings it has received.</Text>
        {field("What would you like to remember?")}
        {action(asking ? "Asking…" : "Ask your Lifelog", async () => {
          setAsking(true); setAnswer(undefined);
          try { setAnswer(await linked.ask(query.trim())); } finally { setAsking(false); }
        }, !query.trim() || asking)}
        {answer && <View style={card}>
          <Text selectable style={body}>{answer.answer}</Text>
          {Object.entries(answer.lines ?? {}).map(([id, line]) => <Text key={id} style={small}>[{id}] {line.text}</Text>)}
        </View>}
      </> : day && linked ? <>
        <Text style={heading}>{day}</Text>
        {snapshot?.talks.map(t => <View key={t.id} style={card}>
          <Text style={heading}>{t.title}</Text>
          <Text style={body}>{t.summary.join("\n")}</Text>
          <TextInput style={input} placeholder="Rename and press Return" placeholderTextColor={c.muted} returnKeyType="done"
            onSubmitEditing={e => { const name = e.nativeEvent.text.trim(); if (name) linked.rename(day, t.id, name).then(again).catch(failed); }} />
        </View>)}
        {snapshot?.lines.map((line, i) => <Text key={i} selectable style={body}>
          <Text style={small}>{clock(line.start)}  {line.speaker?.name}  </Text>{line.text}
        </Text>)}
      </> : <>
        {field("Search your computer archive")}
        <Text style={small}>Transcripts and summaries are saved for offline reading. Find synced pendant audio in Lifelog. Open the web client for imported files.</Text>
        {action("Open web client", web)}
        {days.map(item => <View style={card} key={item.day}>{action(item.day, () => { setSnapshot(undefined); setDay(item.day); })}</View>)}
        {!days.length && <Text style={small}>No matching days saved yet.</Text>}
      </>}
    </ScrollView>}
  </View>;
}
