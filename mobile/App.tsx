import { useFonts } from "expo-font";
import { Brand, Button, dark, fonts, forest, gold, IconButton, light, paper, Signal, ui, type Colours } from "./src/brand";
import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { WebView } from "react-native-webview";

import { Lifelog } from "./src/Lifelog";
import type { Status } from "./src/engine";
import type { Note } from "./src/queue";
import { client, signIn, tidyAddress } from "./src/server";
import { booted, recent, start, stop, subscribe, syncNow } from "./src/service";
import { type Saved, load, save } from "./src/settings";
import { computerLine, pendantLine } from "./src/words";

export default function App() {
  const colours = useColorScheme() === "dark" ? dark : light;
  const [ready, fontError] = useFonts(fonts);
  const [saved, setSaved] = useState<Saved | null | undefined>(undefined);

  useEffect(() => {
    booted.then(load).then((found) => {
      setSaved(found);
      if (found) save(found).catch(() => {}); // saved again so it can be read while the phone is locked
    });
  }, []);

  // Syncing follows the sign-in, whichever screen is up.
  useEffect(() => {
    if (saved === undefined) return;
    if (saved?.local) start(saved);
    else stop();
  }, [saved]);

  const change = useCallback((next: Saved) => {
    save(next).then(() => setSaved(next)).catch(() => Alert.alert("Could not save your settings."));
  }, []);

  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <SafeAreaView edges={["left", "right", "top"]} style={{ flex: 1, backgroundColor: forest }}>
        {saved === undefined || (!ready && !fontError) ? (
          <View style={[ui.center, { flex: 1, gap: 24 }]}>
            <Brand width={160} />
            <ActivityIndicator color={gold} />
          </View>
        ) : saved?.local ? (
          <Home saved={saved} change={change} colours={colours} />
        ) : (
          <Welcome colours={colours} begin={freeWhen => change({
            local: true, address: saved?.address ?? "", token: null, freeWhen,
            alerts: true, live: false, speech: false, restore: true,
          })} />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function Welcome({ colours: c, begin }: { colours: Colours; begin(choice: Saved["freeWhen"]): void }) {
  return <ScrollView contentContainerStyle={{ flexGrow: 1 }}>
    <View style={{ paddingHorizontal: 24, paddingTop: 18, paddingBottom: 28, gap: 16, flexGrow: 1, justifyContent: "center" }}>
      <Brand width={145} />
      <Signal />
      <Text style={[ui.title, { fontSize: 39, lineHeight: 44, color: paper }]}>Your Lifelog,{"\n"}on this phone.</Text>
      <Text style={[ui.copy, { color: "#b5c9bf" }]}>Listen, read and search your recordings offline. No computer required.</Text>
    </View>
    <SafeAreaView edges={["bottom"]} style={{ backgroundColor: c.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
      <View style={[ui.screen, { gap: 14, paddingBottom: 18 }]}>
        <Text style={[ui.heading, { color: c.ink }]}>Connect your pendant</Text>
        <Text style={[ui.copy, { color: c.muted }]}>Keep it nearby and accept the Bluetooth request. If already paired, forget the old pairing over USB. Button pairing erases recordings.</Text>
        <Text style={[ui.small, { color: c.ink }]}>Phone-only setup frees space on the pendant. Your phone may hold the only copy. Deleting the app can erase it.</Text>
        <Button label="Set up on this phone" icon="bluetooth" colours={c} onPress={() => begin("phone")} />
        <Button label="Keep audio on the pendant too" quiet colours={c} onPress={() => begin("computer")} />
      </View>
    </SafeAreaView>
  </ScrollView>;
}

function SignIn({ address: known, done, colours }: { address: string; done: (address: string, token: string) => void; colours: Colours }) {
  const [address, setAddress] = useState(known);
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const input = [ui.input, { color: colours.ink, borderColor: colours.line, backgroundColor: colours.panel }];

  const go = async () => {
    if (!address.trim() || !passcode) return setProblem("Enter the address and the passcode.");
    if (!/^https:\/\//i.test(address.trim())) {
      const allowed = await new Promise<boolean>(resolve => Alert.alert(
        "Connect over HTTP?", "Anyone able to read this connection could see the passcode, recordings and transcripts. Only continue on a trusted private network.",
        [{ text: "Cancel", style: "cancel", onPress: () => resolve(false) },
          { text: "Connect", onPress: () => resolve(true) }]));
      if (!allowed) return;
    }
    setBusy(true);
    setProblem(null);
    try {
      const tidy = tidyAddress(address);
      done(tidy, await signIn(tidy, passcode));
    } catch (err) {
      setProblem(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colours.bg }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={ui.screen} keyboardShouldPersistTaps="handled">
        <Text style={[ui.title, { color: colours.ink }]}>Computer backup</Text>
        <Text style={[ui.copy, { color: colours.muted }]}>
          On your computer, turn on Settings → Phone. Enter the address and passcode below. Use HTTPS for encryption.
        </Text>
        <Text style={[ui.label, { color: colours.ink }]}>Address</Text>
        <TextInput style={input} value={address} onChangeText={setAddress} placeholder="192.168.1.20:4748"
          placeholderTextColor={colours.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url"
          accessibilityLabel="Address" />
        <Text style={[ui.label, { color: colours.ink }]}>Passcode</Text>
        <TextInput style={input} value={passcode} onChangeText={setPasscode} secureTextEntry autoCapitalize="none"
          autoCorrect={false} onSubmitEditing={go} returnKeyType="go" accessibilityLabel="Passcode" />
        <Text style={[ui.small, { color: colours.muted }]}>Connecting uploads pending recordings and downloads transcripts, reminders and saved pendant audio to this phone.</Text>
        {problem ? <Text style={[ui.copy, { color: colours.bad }]} accessibilityRole="alert">{problem}</Text> : null}
        <Button label={busy ? "Connecting" : "Connect and sync"} onPress={go} disabled={busy} colours={colours} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Home({ saved, change, colours }: { saved: Saved; change: (next: Saved) => void; colours: Colours }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [open, setOpen] = useState(false);
  const [linking, setLinking] = useState(false);
  const [web, setWeb] = useState(false);
  const [page, setPage] = useState<"loading" | "shown" | "unreachable">("loading");
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [history, setHistory] = useState(false);
  const [notes, setNotes] = useState<Note[]>([]);

  useEffect(() => subscribe(setStatus), []);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    if (open) recent(12).then(setNotes).catch(() => {});
  }, [open, status?.lastSyncMs]);

  const signOut = () => {
    setWeb(false);
    change({ ...saved, token: null });
    if (saved.token) client(saved.address, saved.token)("/api/logout", {}).catch(() => {});
  };
  // The app has the session as a token; the page needs it as a cookie, and this address swaps one for the other.
  const source = useMemo(
    () => ({ uri: `${saved.address}/api/adopt`, headers: { Authorization: `Bearer ${saved.token}` } }),
    [saved.address, saved.token],
  );
  const second = status && saved.token ? computerLine(status) : null;

  return (
    <View style={{ flex: 1 }}>
      {linking ? <>
        <View style={[ui.between, { padding: 14 }]}><Brand /><IconButton label="Cancel" icon="x" color={paper} onPress={() => setLinking(false)} /></View>
        <SignIn address={saved.address} colours={colours} done={(address, token) => {
          change({ ...saved, address, token, restore: true, freeWhen: "computer" });
          setLinking(false);
        }} />
      </> : web && saved.token ? <View style={{ flex: 1 }}>
        <View style={[ui.between, { padding: 14 }]}><Brand /><IconButton label="Back to phone" icon="x" color={paper} onPress={() => setWeb(false)} /></View>
        {page === "unreachable" ? (
          <View style={[ui.center, { padding: 24, backgroundColor: colours.bg, flex: 1, gap: 16 }]}>
            <Text style={[ui.title, { color: colours.ink, textAlign: "center" }]}>Your computer is out of reach</Text>
            <Text style={[ui.copy, { color: colours.muted, textAlign: "center" }]}>
              Your phone library is available offline. The web client at {saved.address} needs a connection.
            </Text>
            <Button label="Try again" colours={colours} onPress={() => {
              setPage("loading");
              setAttempt((n) => n + 1);
            }} />
          </View>
        ) : (
          <WebView key={attempt} source={source} style={{ flex: 1, backgroundColor: colours.bg }}
            onLoadEnd={() => setPage((was) => (was === "loading" ? "shown" : was))}
            onError={() => setPage("unreachable")}
            onHttpError={(event) => event.nativeEvent.statusCode === 401 && signOut()}
            allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} allowsBackForwardNavigationGestures
            pullToRefreshEnabled />
        )}
      </View> : <Lifelog colours={colours} saved={saved} change={change} status={status}
        settings={() => setOpen(true)} web={() => { setPage("loading"); setWeb(true); }} />}
      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "#071d1866" }}>
          <Pressable style={{ flex: 1 }} onPress={() => setOpen(false)} accessibilityLabel="Close" />
          <SafeAreaView edges={["bottom"]} style={{ backgroundColor: colours.bg, maxHeight: "88%", borderTopLeftRadius: 28, borderTopRightRadius: 28 }}>
          <View style={[ui.between, { paddingHorizontal: 22, paddingTop: 20, paddingBottom: 12 }]}>
            <Text style={[ui.title, { color: colours.ink }]}>Pendant</Text>
            <IconButton icon="x" label="Close settings" color={colours.ink} fill={colours.wash} onPress={() => setOpen(false)} />
          </View>
          <ScrollView contentContainerStyle={[ui.screen, { paddingTop: 0, gap: 16 }]}>
            <View style={{ padding: 20, backgroundColor: forest, borderRadius: 20, gap: 16 }}>
            {status ? (
              <View style={{ gap: 4 }}>
                <Text style={[ui.copy, { color: paper }]}>{pendantLine(status, now)}</Text>
                {second ? <Text style={[ui.copy, { color: "#b5c9bf" }]}>{second}</Text> : null}
                {status.battery !== null ? <Text style={[ui.copy, { color: "#b5c9bf" }]}>Battery {status.battery}%</Text> : null}
                {status.hoursFree !== null ? <Text style={[ui.copy, { color: "#b5c9bf" }]}>Room for {status.hoursFree} more hours</Text> : null}
              </View>
            ) : null}
            <Button yellow icon="refresh-cw" label="Sync now" colours={colours} onPress={() => { syncNow(); }}
              disabled={!status || status?.pendant === "syncing" || status?.pendant === "connecting" || status?.pendant === "looking"} />
            </View>
            <Text style={[ui.label, { color: colours.ink }]}>Computer backup</Text>
            {saved.token ? <>
              <Text style={[ui.small, { color: colours.muted }]}>{saved.address}</Text>
              <View style={ui.row}>
                <Text style={[ui.label, { color: colours.ink, flex: 1 }]}>Download earlier pendant audio</Text>
                <Switch accessibilityLabel="Download earlier pendant audio" value={saved.restore}
                  onValueChange={restore => change({ ...saved, restore })} trackColor={{ true: colours.accent }} />
              </View>
              <Text style={[ui.small, { color: colours.muted }]}>Disconnecting keeps local recordings. Any pending reminder changes for this session will stop syncing.</Text>
              <Button label="Disconnect computer" quiet colours={colours} onPress={() => {
                setOpen(false); signOut();
              }} />
            </> : <Button label="Connect a computer" quiet colours={colours} onPress={() => {
              setOpen(false); setLinking(true);
            }} />}
            <View style={[ui.row, { borderTopColor: colours.line, borderTopWidth: 1, paddingTop: 16 }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[ui.label, { color: colours.ink }]} nativeID="free-label">Free space after saving on this phone</Text>
                <Text style={[ui.small, { color: colours.muted }]}>
                  When on, this phone may hold the only copy. When off, audio stays on the pendant until a computer confirms receipt. Without a backup the pendant can fill up.
                </Text>
              </View>
              <Switch value={saved.freeWhen === "phone"} accessibilityLabelledBy="free-label"
                onValueChange={(on) => on ? Alert.alert("Free space on the pendant?", "After syncing, this phone may hold the only copy of your audio.", [
                  { text: "Cancel", style: "cancel" },
                  { text: "Allow", onPress: () => change({ ...saved, freeWhen: "phone" }) },
                ]) : change({ ...saved, freeWhen: "computer" })}
                trackColor={{ true: colours.accent }} />
            </View>
            <View style={[ui.row, { borderTopColor: colours.line, borderTopWidth: 1, paddingTop: 16 }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[ui.label, { color: colours.ink }]} nativeID="alerts-label">Tell me when syncing stops</Text>
                <Text style={[ui.small, { color: colours.muted }]}>
                  A notification if nothing has come from the pendant for four hours, or it is nearly full. Never at night.
                </Text>
              </View>
              <Switch value={saved.alerts} accessibilityLabelledBy="alerts-label"
                onValueChange={(on) => change({ ...saved, alerts: on })} trackColor={{ true: colours.accent }} />
            </View>
            <View style={[ui.row, { borderTopColor: colours.line, borderTopWidth: 1, paddingTop: 16 }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[ui.label, { color: colours.ink }]} nativeID="live-label">Sync as you talk (experimental)</Text>
                <Text style={[ui.small, { color: colours.muted }]}>
                  Sync when the pendant hears speech, even with the app in the background. This may use more battery.
                </Text>
              </View>
              <Switch value={saved.live} accessibilityLabelledBy="live-label"
                onValueChange={(on) => { change({ ...saved, live: on }); setTimeout(syncNow, 500); }}
                trackColor={{ true: colours.accent }} />
            </View>
            {notes.length ? (
              <View style={[ui.row, { borderTopColor: colours.line, borderTopWidth: 1, paddingTop: 16 }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Button quiet label={history ? "Hide sync history" : "Show sync history"} colours={colours} onPress={() => setHistory(!history)} />
                  {history && notes.map((each, index) => (
                    <Text key={index} style={[ui.small, { color: colours.muted }]}>
                      {new Date(each.atMs).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}  {each.what}
                    </Text>
                  ))}
                </View>
              </View>
            ) : null}
          </ScrollView>
        </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}
