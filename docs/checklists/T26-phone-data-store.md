# Phone checklist: data store, hashing and limits (T26)

Phone browsers cannot be driven from CI, so these checks are run by hand. Write the results
(phone model, OS and browser version, numbers) in a comment on issue #61 or the PR.

## A. In the published app (any phone)

1. Open the app, pass the language screens, open **Settings**, then **Storage and backup** (app level).
2. **Data space** box is shown: "Data: 0.0 MB of N MB" and "Room left: … MB".
3. **Maximum space for data (MB)** shows N. Expected: the smaller of 1024 and half the quota the
   browser reports (part B step 3 shows the quota). Note N.
4. **Maximum size per file and per import (MB)** shows 5.
5. Change the space limit to 300: the Data space box shows "of 300.0 MB" at once. Reload the app:
   still 300. Set it back with the reset button.

## B. Hashing benchmark (test page; not part of the published app)

The test page needs a secure context (`crypto.subtle`): `localhost` or HTTPS.

Android (Chrome, USB debugging on):

1. On the computer: `npm ci`, `MUSTRAIN_E2E_HARNESS=1 npm run build`, `npx vite preview --port 4173`.
2. `adb reverse tcp:4173 tcp:4173`, then on the phone open
   `http://localhost:4173/mustrain/e2e/harness/data.html`.
3. Copy test files to the phone (e.g. made with
   `head -c 5M /dev/urandom > bench-5.bin`, likewise 50M and 500M), pick one with the file
   button, press **Run hashing benchmark**. Repeat for 5, 50 and 500 MB.
4. Note per file: time and longest UI stall of `chunked-worker`, `chunked-main`, `plain-main`,
   and the reported quota. A failure line (for example on 500 MB) is a result too: note it.
5. Memory: in desktop Chrome open `chrome://inspect`, inspect the tab, open
   **Performance monitor** (JS heap size) while the benchmark runs; note the highest value for
   each method. For a rough whole-app view use Android Settings › Developer options › Memory.

iPhone (Safari): an HTTPS address for the test page is needed (plain `http://<computer-ip>`
is not a secure context). No tested recipe yet; note "not run" if none is available.

## C. Limits (needs the Recorder, T23, or Looper import, T24, merged)

1. Set the per-file limit to 1 MB; record longer than about a minute or import a 2 MB file:
   refused with a notice, nothing stored.
2. Set the space limit just above the data used: the notice "nearly full" appears from about
   80 %; at the limit new recordings are blocked and nothing is deleted.

## What is known from desktop (headless Chrome 158, Linux, 2 CPUs)

See the PR of T26 (#61) for the measured numbers. Phone values are unknown until this list is
run.
