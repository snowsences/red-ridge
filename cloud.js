import { initializeApp } from "./vendor/firebase-app.js";
import {
  getAuth,
  setPersistence,
  browserLocalPersistence,
  GoogleAuthProvider,
  signInWithPopup,
  onAuthStateChanged,
  signOut,
} from "./vendor/firebase-auth.js";
import { OWNER, reconcileRecord, equalValue } from "./core.mjs?v=112-cooking-log-recipe-layout";
// Firestore is the largest bundle; signed-out visitors never need it. A saved session starts the download
// alongside Auth so returning users are not slowed down by loading the two one after the other.
let firestoreModule = null;
const loadFirestore = () => (firestoreModule ||= import("./vendor/firebase-firestore.js"));
export async function connect(config, trusted, callbacks) {
  const app = initializeApp(config, "red-ridge");
  const auth = getAuth(app);
  try {
    if (Object.keys(localStorage).some((key) => key.startsWith("firebase:authUser:"))) loadFirestore();
  } catch {}
  await setPersistence(auth, browserLocalPersistence);
  let fs = null,
    db = null,
    stops = [],
    photoStop = null;
  const firestore = async () => {
    if (!db) {
      fs = await loadFirestore();
      db ||= fs.initializeFirestore(app, {
        localCache: trusted
          ? fs.persistentLocalCache({ tabManager: fs.persistentMultipleTabManager() })
          : fs.memoryLocalCache(),
      });
    }
    return db;
  };
  const col = (name) => fs.collection(db, "users", OWNER, name === "photos" ? "dailyPhotos" : "dailyRecords");
  const listen = (name) =>
    fs.onSnapshot(
      col(name),
      { includeMetadataChanges: true },
      (snap) =>
        callbacks.snapshot(
          name,
          snap.docs.map((d) => ({ ...d.data(), id: d.id })),
          snap.metadata,
        ),
      (err) =>
        callbacks.error("Sync is unavailable. Check Red Ridge’s Firestore rules in Settings. " + err.code),
    );
  const stop = () => {
    stops.forEach((f) => f());
    stops = [];
    photoStop?.();
    photoStop = null;
  };
  // Dedicated owner-only settings, never included in the journal or backup queries.
  const inboxRef = () => {
    if (auth.currentUser?.uid !== OWNER || !db) throw Error("Sign in to connect the recipe inbox.");
    return fs.doc(db, "users", OWNER, "privateSettings", "recipeInbox");
  };
  const leaseMs = 5 * 60 * 1000;
  const recipeInboxAccount = {
    // Reads the connection without writing, so checking an inbox with nothing new costs no writes.
    async peek() {
      const snap = await fs.getDoc(inboxRef());
      return { token: snap.exists() ? snap.data().token : "" };
    },
    acquire(device, legacyToken = "") {
      const ref = inboxRef();
      return fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(ref),
          data = snap.exists() ? snap.data() : null,
          now = Date.now();
        // Only migrate a device token if the account has never been configured.
        const token = data ? data.token : legacyToken;
        if (!token) return { state: "disconnected" };
        if (data?.leaseOwner && data.leaseOwner !== device && data.leaseUntil > now) return { state: "busy" };
        tx.set(ref, { token, leaseOwner: device, leaseUntil: now + leaseMs });
        return { state: "acquired", token };
      });
    },
    renew(device, token) {
      const ref = inboxRef();
      return fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(ref),
          data = snap.data();
        if (!data || data.token !== token || data.leaseOwner !== device) return false;
        tx.update(ref, { leaseUntil: Date.now() + leaseMs });
        return true;
      });
    },
    release(device) {
      const ref = inboxRef();
      return fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(ref),
          data = snap.data();
        if (data?.leaseOwner === device) tx.update(ref, { leaseOwner: "", leaseUntil: 0 });
      });
    },
    configure(token) {
      const ref = inboxRef();
      return fs.runTransaction(db, async (tx) => {
        const snap = await tx.get(ref),
          data = snap.data();
        if (data?.leaseOwner && data.leaseUntil > Date.now())
          throw Error("Another device is syncing. Try again after it finishes.");
        tx.set(ref, { token, leaseOwner: "", leaseUntil: 0 });
      });
    },
  };
  onAuthStateChanged(auth, async (user) => {
    stop();
    if (user && user.uid !== OWNER) {
      callbacks.error("This Google account is not authorized for Red Ridge.");
      await signOut(auth);
      return;
    }
    callbacks.auth(user);
    if (!user) return;
    try {
      await firestore();
    } catch {
      callbacks.error("Could not load sync. Check your connection and reload Red Ridge.");
      return;
    }
    if (auth.currentUser?.uid !== user.uid || stops.length) return;
    stops.push(listen("records"));
  });
  return {
    recipeInboxAccount,
    signIn: () => signInWithPopup(auth, new GoogleAuthProvider()),
    signOut: async () => {
      stop();
      await signOut(auth);
      if (db) {
        await fs.terminate(db);
        if (trusted) await fs.clearIndexedDbPersistence(db);
      }
    },
    token() {
      if (auth.currentUser?.uid !== OWNER) throw Error("Sign in to upload photos.");
      return auth.currentUser.getIdToken();
    },
    wait: () => (db ? fs.waitForPendingWrites(db) : Promise.resolve()),
    // Legacy base64 photos are only subscribed to while some record still points at one.
    watchPhotos() {
      if (!photoStop && db && stops.length && auth.currentUser?.uid === OWNER) photoStop = listen("photos");
      return !!photoStop;
    },
    write(ops) {
      if (auth.currentUser?.uid !== OWNER || !db) throw Error("Sign in to save.");
      const refs = ops.map((op) => fs.doc(col(op.collection || "records"), op.id));
      return fs.runTransaction(db, async (tx) => {
        const snapshots = await Promise.all(refs.map((ref) => tx.get(ref)));
        for (let i = 0; i < ops.length; i++) {
          const op = ops[i],
            remote = snapshots[i].exists() ? snapshots[i].data() : null;
          if (op.remove) {
            if (remote && !equalValue(op.base, remote))
              throw Error("Entry changed on another device; deletion not applied.");
            if (remote) tx.delete(refs[i]);
          } else {
            let next;
            try {
              next = reconcileRecord(op.base, op.value, remote);
            } catch (err) {
              throw Object.assign(err, { recordId: op.id });
            }
            if (!equalValue(next, remote)) tx.set(refs[i], next);
          }
        }
      });
    },
  };
}
