import { StatusBar } from "expo-status-bar";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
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

export type Colours = { bg: string; panel: string; ink: string; muted: string; accent: string; onAccent: string; line: string; bad: string };
const LIGHT: Colours = { bg: "#eef2ef", panel: "#ffffff", ink: "#13201a", muted: "#5e6e66", accent: "#0b6b58", onAccent: "#ffffff", line: "#d5ddd8", bad: "#a3341f" };
const DARK: Colours = { bg: "#0f1613", panel: "#18211d", ink: "#e4ece7", muted: "#8fa097", accent: "#63d2b6", onAccent: "#0f1613", line: "#2a3530", bad: "#ff9b85" };

export default function App() {
  const colours = useColorScheme() === "dark" ? DARK : LIGHT;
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
      <StatusBar style="auto" />
      <SafeAreaView style={{ flex: 1, backgroundColor: colours.bg }}>
        {saved === undefined ? (
          <View style={styles.centre}>
            <ActivityIndicator color={colours.accent} />
          </View>
        ) : saved?.local ? (
          <Home saved={saved} change={change} colours={colours} />
        ) : (
          <ScrollView contentContainerStyle={[styles.form, { flexGrow: 1, justifyContent: "center", gap: 18 }]}>
            <Image source={require("./assets/icon.png")} style={{ width: 76, height: 76, borderRadius: 19 }} />
            <Text style={{ fontSize: 38, fontWeight: "800", letterSpacing: -1.6, color: colours.ink }}>Limitful</Text>
            <Text style={[styles.title, { color: colours.ink }]}>Your Lifelog lives on this phone.</Text>
            <Text style={[styles.body, { color: colours.muted }]}>Keep your pendant nearby and accept the Bluetooth request. If it’s paired elsewhere, forget the old pairing over USB first. Button pairing erases recordings.</Text>
            <Text style={[styles.body, { color: colours.muted }]}>Once audio is saved here, the pendant can erase its copy. Until you connect a backup, losing your phone or deleting this app means losing those recordings.</Text>
            <Button colours={colours} label="Set up on this phone" onPress={() => change({
              local: true, address: saved?.address ?? "", token: null, freeWhen: "phone", alerts: true, live: false, speech: false, restore: true,
            })} />
            <Button colours={colours} label="Keep audio on the pendant too" quiet onPress={() => change({
              local: true, address: saved?.address ?? "", token: null, freeWhen: "computer", alerts: true, live: false, speech: false, restore: true,
            })} />
          </ScrollView>
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

function SignIn({ address: known, done, colours }: { address: string; done: (address: string, token: string) => void; colours: Colours }) {
  const [address, setAddress] = useState(known);
  const [passcode, setPasscode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const input = [styles.input, { color: colours.ink, borderColor: colours.line, backgroundColor: colours.panel }];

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
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
        <Text style={[styles.title, { color: colours.ink }]}>Connect to your Lifelog</Text>
        <Text style={[styles.body, { color: colours.muted }]}>
          On your computer, open the Lifelog, go to Settings, Phone, and turn on phone access. It shows the address to
          type here. Connecting sends all pending recordings to that computer and downloads its transcripts, reminders and saved pendant recordings. These take up space on this phone.
          Use HTTPS for encryption. HTTP sends your passcode and recordings in clear text. Only use HTTP on a trusted private network.
        </Text>
        <Text style={[styles.label, { color: colours.ink }]}>Address</Text>
        <TextInput style={input} value={address} onChangeText={setAddress} placeholder="192.168.1.20:4748"
          placeholderTextColor={colours.muted} autoCapitalize="none" autoCorrect={false} keyboardType="url"
          accessibilityLabel="Address" />
        <Text style={[styles.label, { color: colours.ink }]}>Passcode</Text>
        <TextInput style={input} value={passcode} onChangeText={setPasscode} secureTextEntry autoCapitalize="none"
          autoCorrect={false} onSubmitEditing={go} returnKeyType="go" accessibilityLabel="Passcode" />
        {problem ? <Text style={[styles.body, { color: colours.bad }]} accessibilityRole="alert">{problem}</Text> : null}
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
        <Button quiet label="Cancel" colours={colours} onPress={() => setLinking(false)} />
        <SignIn address={saved.address} colours={colours} done={(address, token) => {
          change({ ...saved, address, token, restore: true, freeWhen: "computer" });
          setLinking(false);
        }} />
      </> : web && saved.token ? <View style={{ flex: 1 }}>
        <Button quiet label="Back to phone" colours={colours} onPress={() => setWeb(false)} />
        {page === "unreachable" ? (
          <View style={[styles.centre, { padding: 24 }]}>
            <Text style={[styles.title, { color: colours.ink, textAlign: "center" }]}>Your computer is out of reach</Text>
            <Text style={[styles.body, { color: colours.muted, textAlign: "center" }]}>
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
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityHint="Shows pendant and sync details"
        style={[styles.strip, { backgroundColor: colours.panel, borderTopColor: colours.line }]}>
        {status?.pendant === "syncing" || status?.pendant === "connecting" || status?.pendant === "looking" ? (
          <ActivityIndicator size="small" color={colours.accent} />
        ) : (
          <View style={[styles.dot, { backgroundColor: status?.pendant === "error" ? colours.bad : status?.pendant === "idle" ? colours.accent : colours.muted }]} />
        )}
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={[styles.stripText, { color: colours.ink }]}>
            {status ? pendantLine(status, now) : "Starting"}
          </Text>
          {second ? <Text numberOfLines={1} style={[styles.stripSmall, { color: colours.muted }]}>{second}</Text> : null}
        </View>
      </Pressable>

      <Modal visible={open} animationType="slide" transparent onRequestClose={() => setOpen(false)}>
        <View style={{ flex: 1 }}>
        <Pressable style={styles.shade} onPress={() => setOpen(false)} accessibilityLabel="Close" />
        <SafeAreaView edges={["bottom"]} style={[styles.sheet, { backgroundColor: colours.panel }]}>
          <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }}>
            <Text style={[styles.title, { color: colours.ink }]}>Pendant</Text>
            {status ? (
              <View style={{ gap: 4 }}>
                <Text style={[styles.body, { color: status.pendant === "error" ? colours.bad : colours.ink }]}>{pendantLine(status, now)}</Text>
                {second ? <Text style={[styles.body, { color: colours.muted }]}>{second}</Text> : null}
                {status.battery !== null ? <Text style={[styles.body, { color: colours.muted }]}>Battery {status.battery}%</Text> : null}
                {status.hoursFree !== null ? <Text style={[styles.body, { color: colours.muted }]}>Room for {status.hoursFree} more hours</Text> : null}
              </View>
            ) : null}
            <Button label="Sync now" colours={colours} onPress={() => { syncNow(); }}
              disabled={!status || status?.pendant === "syncing" || status?.pendant === "connecting" || status?.pendant === "looking"} />
            <Text style={[styles.label, { color: colours.ink }]}>Computer backup</Text>
            {saved.token ? <>
              <Text style={[styles.small, { color: colours.muted }]}>{saved.address}</Text>
              <View style={styles.row}>
                <Text style={[styles.label, { color: colours.ink, flex: 1 }]}>Download earlier pendant audio</Text>
                <Switch accessibilityLabel="Download earlier pendant audio" value={saved.restore}
                  onValueChange={restore => change({ ...saved, restore })} trackColor={{ true: colours.accent }} />
              </View>
              <Text style={[styles.small, { color: colours.muted }]}>Disconnecting keeps local recordings. Any pending reminder changes for this session will stop syncing.</Text>
              <Button label="Disconnect computer" quiet colours={colours} onPress={() => {
                setOpen(false); signOut();
              }} />
            </> : <Button label="Connect a computer" quiet colours={colours} onPress={() => {
              setOpen(false); setLinking(true);
            }} />}
            <View style={[styles.row, { borderTopColor: colours.line }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.label, { color: colours.ink }]} nativeID="free-label">Free space after saving on this phone</Text>
                <Text style={[styles.small, { color: colours.muted }]}>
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
            <View style={[styles.row, { borderTopColor: colours.line }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.label, { color: colours.ink }]} nativeID="alerts-label">Tell me when syncing stops</Text>
                <Text style={[styles.small, { color: colours.muted }]}>
                  A notification if nothing has come from the pendant for four hours, or it is nearly full. Never at night.
                </Text>
              </View>
              <Switch value={saved.alerts} accessibilityLabelledBy="alerts-label"
                onValueChange={(on) => change({ ...saved, alerts: on })} trackColor={{ true: colours.accent }} />
            </View>
            <View style={[styles.row, { borderTopColor: colours.line }]}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[styles.label, { color: colours.ink }]} nativeID="live-label">Sync as you talk (experimental)</Text>
                <Text style={[styles.small, { color: colours.muted }]}>
                  Off: with the app off screen, it syncs when the pendant comes back in reach or its battery level
                  moves. On: the pendant also tells the phone whenever it hears something, so recordings arrive
                  within minutes. Likely to use more of the pendant's battery; not yet measured.
                </Text>
              </View>
              <Switch value={saved.live} accessibilityLabelledBy="live-label"
                onValueChange={(on) => { change({ ...saved, live: on }); setTimeout(syncNow, 500); }}
                trackColor={{ true: colours.accent }} />
            </View>
            {notes.length ? (
              <View style={[styles.row, { borderTopColor: colours.line }]}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[styles.label, { color: colours.ink }]}>Lately</Text>
                  {notes.map((each, index) => (
                    <Text key={index} style={[styles.small, { color: colours.muted }]}>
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

function Button({ label, onPress, disabled, quiet, colours }: { label: string; onPress: () => void; disabled?: boolean; quiet?: boolean; colours: Colours }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ disabled: !!disabled }}
      style={({ pressed }) => [
        styles.button,
        quiet ? { borderWidth: 1, borderColor: colours.line } : { backgroundColor: colours.accent },
        (pressed || disabled) && { opacity: 0.6 },
      ]}>
      <Text style={[styles.buttonText, { color: quiet ? colours.ink : colours.onAccent }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  centre: { flex: 1, alignItems: "center", justifyContent: "center", gap: 14 },
  form: { padding: 24, gap: 10, maxWidth: 520, width: "100%", alignSelf: "center" },
  title: { fontSize: 22, fontWeight: "700" },
  body: { fontSize: 16, lineHeight: 23 },
  small: { fontSize: 14, lineHeight: 20 },
  label: { fontSize: 16, fontWeight: "600", marginTop: 6 },
  input: { fontSize: 17, borderWidth: 1, borderRadius: 10, paddingHorizontal: 14, paddingVertical: 12 },
  button: { minHeight: 48, borderRadius: 10, paddingHorizontal: 18, alignItems: "center", justifyContent: "center", marginTop: 6 },
  buttonText: { fontSize: 17, fontWeight: "600" },
  strip: { flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, minHeight: 48, paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth },
  stripText: { fontSize: 15, fontWeight: "500" },
  stripSmall: { fontSize: 13 },
  dot: { width: 10, height: 10, borderRadius: 5, marginHorizontal: 5 },
  shade: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { borderTopLeftRadius: 18, borderTopRightRadius: 18, maxHeight: "80%" },
  row: { flexDirection: "row", alignItems: "center", gap: 14, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
});
